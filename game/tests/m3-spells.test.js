/* V3 "Brawl" — commander's spells (docs/V3-mechanics.md §7, §14.11) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { E, CM, mk, at, phase, idx, K1, K2 } = require('./m3-helpers.js');

function armed(setup, armies, extra) {
  const s = phase(mk(setup, Object.assign({ armies: armies || { p1: 'tokugawa', p2: 'maurya' } }, extra || {})), 'brawl');
  s.players.p1.m3.spell = 1;
  return s;
}
function attacksFrom(s, sq) { return E.legalActions(s).filter(function (a) { return a.from === sq && a.type === 'attack'; }); }

test('m3 §14.11: a charge is needed; one cast per turn; the cast is free and comes before the move', function () {
  const setup = { p1: [K1, { sq: 'b2', cls: 'P' }], p2: [K2, { sq: 'd5', cls: 'N' }, { sq: 'e6', cls: 'B' }] };
  let s = armed(setup);
  s.players.p1.m3.spell = 0;
  assert.ok(!E.legalActions(s).some(function (a) { return a.type === 'spell'; }));
  assert.throws(function () { E.apply(s, { type: 'spell', at: 'd5' }); }, /no spell charge/);
  s = armed(setup);
  assert.ok(E.legalActions(s).some(function (a) { return a.type === 'spell' && a.at === 'd5'; }));
  const r = E.apply(s, { type: 'spell', at: 'd5' });
  s = r.state;
  assert.strictEqual(s.turn, 'p1', 'the caster still moves');
  assert.strictEqual(s.players.p1.m3.spell, 0); assert.strictEqual(s.players.p1.m3.casts, 1);
  assert.ok(r.events.some(function (e) { return e.t === 'm3spell' && e.spell === 'kamikaze' && e.tiles.length === 9; }));
  s.players.p1.m3.spell = 1;
  assert.throws(function () { E.apply(s, { type: 'spell', at: 'e6' }); }, /one spell per turn/);
  assert.ok(!E.legalActions(s).some(function (a) { return a.type === 'spell'; }));
  s = E.apply(s, { type: 'move', from: 'b2', to: 'b3' }).state;
  assert.strictEqual(s.turn, 'p2');
});

test('m3 §14.11: legality — 3×3 centres on files b–g, ranks 2–7; ≥ 1 changeable enemy; never leaving the own King in check', function () {
  // p2's pawn on c3 shields a1 from the bishop on e5; Kamikaze would blow it to c4 and open the diagonal
  const s = armed({ p1: [K1, { sq: 'h2', cls: 'P' }], p2: [K2, { sq: 'c3', cls: 'P' }, { sq: 'e5', cls: 'B' }, { sq: 'g4', cls: 'N' }] });
  const cs = E.m3.spellCenters(s);
  assert.ok(cs.every(function (c) { return 'bcdefg'.indexOf(c[0]) >= 0 && +c[1] >= 2 && +c[1] <= 7; }));
  assert.ok(cs.indexOf('c2') < 0, 'pushing the shield away would leave a1 in check');
  assert.strictEqual(E.m3.spellPreview(s, 'c2').legal, false);
  assert.ok(cs.indexOf('d4') >= 0, 'with the bishop inside the footprint it is stunned, so no check');
  assert.ok(cs.indexOf('g4') >= 0);
  assert.ok(cs.indexOf('c7') < 0, 'no enemy inside');
  assert.throws(function () { E.apply(s, { type: 'spell', at: 'c2' }); }, /no legal spell/);
  assert.throws(function () { E.apply(s, { type: 'spell', at: 'h4' }); }, /no legal spell/);
  // round 3: a footprint with only the enemy King is legal — every spell Binds an enemy King inside (he is not blown away)
  const k = armed({ p1: [K1, { sq: 'b2', cls: 'P' }], p2: [{ sq: 'f6', cls: 'K' }, { sq: 'a7', cls: 'P' }] });
  const pv = E.m3.spellPreview(k, 'f6');
  assert.strictEqual(pv.legal, true); assert.deepStrictEqual(pv.kings, ['f6']); assert.deepStrictEqual(pv.targets, ['f6']);
  const rk = E.apply(k, { type: 'spell', at: 'f6' });
  assert.strictEqual(at(rk.state, 'f6').cls, 'K', 'Kamikaze does not push the King');
  assert.strictEqual(at(rk.state, 'f6').m3.st.bound, true, 'the King is Bound');
  assert.ok(rk.events.find(function (e) { return e.t === 'm3spell'; }).hits.some(function (h) { return h.king && h.effect === 'bind'; }));
  CM.SPELL.kingBind = false;
  try { assert.strictEqual(E.m3.spellPreview(k, 'f6').legal, false, 'without kingBind: not a Kamikaze / Nāgapāśa target'); } finally { CM.SPELL.kingBind = true; }
});

test('m3 §14.11: Kamikaze — blown toward the own back rank, edge-nearest first (chains), blocked pushes slam for 1, all stunned', function () {
  let s = armed({ p1: [K1, { sq: 'b2', cls: 'P' }], p2: [K2, { sq: 'd5', cls: 'N' }, { sq: 'd6', cls: 'R' }, { sq: 'f6', cls: 'B' }, { sq: 'f7', cls: 'P' }, { sq: 'e6', cls: 'N', hp: 1 }, { sq: 'e7', cls: 'R' }] });
  const r = E.apply(s, { type: 'spell', at: 'e6' });
  s = r.state;
  assert.strictEqual(at(s, 'd7').cls, 'R'); assert.strictEqual(at(s, 'd6').cls, 'N', 'the chain moves together');
  assert.strictEqual(at(s, 'e8').cls, 'R'); assert.strictEqual(at(s, 'e7').cls, 'N');
  assert.strictEqual(at(s, 'f7').cls, 'P'); assert.strictEqual(at(s, 'f7').hp, 1, 'a pawn cannot be blown onto its own back rank: slam');
  assert.strictEqual(at(s, 'f6').hp, 1, 'blocked by the pawn: slam');
  const ev = r.events.find(function (e) { return e.t === 'm3spell'; });
  assert.deepStrictEqual(ev.hits.map(function (h) { return h.effect; }).sort(), ['push', 'push', 'push', 'push', 'slam', 'slam']);
  ['d6', 'd7', 'e7', 'e8', 'f6', 'f7'].forEach(function (sq) { assert.strictEqual(at(s, sq).m3.st.stun, true, sq); });
  assert.strictEqual(at(s, 'h8').m3.st.stun, false, 'the King is never affected');
  s = E.apply(s, { type: 'move', from: 'b2', to: 'b3' }).state;
  // stunned: may move, may not attack / rob / recruit
  const acts = E.legalActions(s);
  assert.ok(acts.some(function (a) { return a.from === 'd6' && a.type === 'move'; }));
  assert.ok(!acts.some(function (a) { return ['d6', 'd7', 'e7', 'e8', 'f6', 'f7'].indexOf(a.from) >= 0 && a.type !== 'move'; }));
  s = E.apply(s, { type: 'move', from: 'h8', to: 'g8' }).state;
  assert.strictEqual(at(s, 'd6').m3.st.stun, false, 'the status ends with the affected side\'s next turn');
  // a slam can kill
  let k = armed({ p1: [K1, { sq: 'b2', cls: 'P' }], p2: [K2, { sq: 'c7', cls: 'N', hp: 1 }, { sq: 'c8', cls: 'R' }] });
  k = E.apply(k, { type: 'spell', at: 'c7' }).state;
  assert.ok(!at(k, 'c7'));
  assert.strictEqual(k.players.p1.m3.gold, 0, 'spell kills pay nobody');
});

test('m3 §14.11: Nāgapāśa — every non-King enemy is Bound (no move, attack, rob or recruit; −2 D)', function () {
  let s = armed({ p1: [K1, { sq: 'd3', cls: 'R' }], p2: [K2, { sq: 'd5', cls: 'N' }, { sq: 'c6', cls: 'B' }] }, { p1: 'maurya', p2: 'china' });
  const before = E._.combatCtx3(s, idx('d3'), idx('d5'), {}).defMod;
  s = E.apply(s, { type: 'spell', at: 'd5' }).state;
  assert.strictEqual(at(s, 'd5').m3.st.bound, true); assert.strictEqual(at(s, 'c6').m3.st.bound, true);
  assert.strictEqual(E._.combatCtx3(s, idx('d3'), idx('d5'), {}).defMod, before - 2);
  assert.strictEqual(E.m3.optionsAt(s, 'd3', 'd5').find(function (o) { return o.type === 'attack'; }).action.type, 'attack');
  s = E.apply(s, { type: 'move', from: 'd3', to: 'e3' }).state;
  const acts = E.legalActions(s);
  assert.ok(!acts.some(function (a) { return a.from === 'd5' || a.from === 'c6'; }));
});

test('m3 §14.11: Zhuge Volley — one d20 per enemy: 1–7 nothing, 8–16 1 damage, 17–20 K.O.; the King at most 1 and never below 1', function () {
  const setup = { p1: [K1, { sq: 'b2', cls: 'P' }], p2: [{ sq: 'e7', cls: 'K' }, { sq: 'd6', cls: 'N' }, { sq: 'e6', cls: 'R', wins: 2 }, { sq: 'f6', cls: 'B' }] };
  let s = armed(setup, { p1: 'china', p2: 'tokugawa' });
  const r = E.apply(s, { type: 'spell', at: 'e6', faces: [17, 8, 7, 20] });   // board order: d6 e6 f6 e7
  s = r.state;
  const all = r.events.find(function (e) { return e.t === 'm3spell'; }).hits, hits = all.filter(function (h) { return !h.king; });
  assert.ok(all.some(function (h) { return h.king && h.effect === 'bind'; }) && at(s, 'e7').m3.st.bound, 'round 3: the King inside is Bound too');
  assert.deepStrictEqual(hits.map(function (h) { return h.face; }), [17, 8, 7, 20]);
  assert.deepStrictEqual(hits.map(function (h) { return h.effect; }), ['ko', 'wound', 'none', 'wound']);
  assert.strictEqual(at(s, 'e7').hp, 1, 'King (2 HP): a single point of damage (face 20 is no K.O.)');
  assert.strictEqual(at(s, 'e7').armour, false, 'owner round 2: no Royal Armour');
  assert.ok(!at(s, 'd6'), 'face 17: K.O.');
  assert.strictEqual(at(s, 'e6').hp, 1, 'face 8: 1 damage');
  assert.strictEqual(at(s, 'f6').hp, 2, 'face 7: nothing');
  assert.strictEqual(s.players.p1.m3.gold, 0); assert.strictEqual(s.players.p1.m3.bounty, 0);
  // a King on 1 HP takes no Zhuge damage (round 3: he is still Bound, so the cast is legal)
  const k = armed({ p1: [K1, { sq: 'b2', cls: 'P' }], p2: [{ sq: 'e7', cls: 'K', hp: 1 }, { sq: 'a7', cls: 'P' }] }, { p1: 'china', p2: 'tokugawa' });
  assert.strictEqual(E.m3.spellPreview(k, 'e6').legal, true);
  const rk = E.apply(k, { type: 'spell', at: 'e6', faces: [20] }).state;
  assert.strictEqual(at(rk, 'e7').hp, 1); assert.strictEqual(at(rk, 'e7').m3.st.bound, true);
  const k2 = armed({ p1: [K1, { sq: 'b2', cls: 'P' }], p2: [{ sq: 'e7', cls: 'K', hp: 2 }, { sq: 'a7', cls: 'P' }] }, { p1: 'china', p2: 'tokugawa' });
  assert.strictEqual(at(E.apply(k2, { type: 'spell', at: 'e6', faces: [20] }).state, 'e7').hp, 1);
});

test('m3 §14.11: War Curse (every other army) — −3 D on enemies in the 3×3', function () {
  let s = armed({ p1: [K1, { sq: 'd3', cls: 'R' }], p2: [K2, { sq: 'd5', cls: 'N' }] });
  s.players.p1.army = 'mongols';
  assert.strictEqual(E.m3.spell(s, 'p1').id, 'warCurse');
  const before = E._.combatCtx3(s, idx('d3'), idx('d5'), {}).defMod;
  s = E.apply(s, { type: 'spell', at: 'd5' }).state;
  assert.strictEqual(at(s, 'd5').m3.st.curse, true);
  assert.strictEqual(E._.combatCtx3(s, idx('d3'), idx('d5'), {}).defMod, before - 3);
  assert.strictEqual(E.m3.spellPreview(s, 'd5').legal, false, 'an already cursed enemy cannot be changed again');
});

test('m3 §14.11: a spell is not an attack — no wins, no gold, no recovery flag', function () {
  let s = armed({ p1: [K1, { sq: 'd3', cls: 'R' }], p2: [K2, { sq: 'd5', cls: 'N', hp: 1 }, { sq: 'd6', cls: 'P' }] }, { p1: 'tokugawa', p2: 'maurya' });
  s = E.apply(s, { type: 'spell', at: 'd5' }).state;
  assert.ok(!at(s, 'd5') || at(s, 'd5').m3.rec === null);
  s.board.forEach(function (p) { if (p) { assert.strictEqual(p.m3.rec, null); assert.strictEqual(p.m3.wins, 0); } });
  assert.strictEqual(s.players.p1.m3.gold, 0);
});
