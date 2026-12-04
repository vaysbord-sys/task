/* v2-engine.test.js — docs/V2-mechanics.md §1–§4, §6, §7, §10: the V2 rules on tier v4 with cfg.mech 'v2'.
 * Every % is an exact count over the 400 face pairs. V1 (no cfg.mech) must stay exactly as before. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data;

const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
const cnt = o => { const c = {}; Object.keys(o.p).forEach(k => { c[k] = Math.round(o.p[k] * 400); }); return c; };
/** a V2 match from a setup: p1 / p2 lists of {sq, cls, …extra V2 fields}; Kings far away unless given */
function m2(p1, p2, extra) {
  if (!p1.some(e => e.cls === 'K')) p1 = p1.concat([{ sq: 'a1', cls: 'K' }]);
  if (!p2.some(e => e.cls === 'K')) p2 = p2.concat([{ sq: 'h8', cls: 'K' }]);
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 'v4', mech: 'v2', seed: 41, clock: { ms: D.MATCH_MS }, setup: { p1, p2 } }, extra || {}));
}
const A = (from, to, o) => Object.assign({ type: 'attack', from, to }, o || {});
// 2026-12-04 «mayhem» bands: backfire 21 · miss 45 · wound (graze) 39 · KILL (crit) 295 of 400
const EVEN2 = { backfire: 21, miss: 45, graze: 39, hit: 0, heavy: 0, crit: 295 };
const line = (o, side, kind) => (o[side].lines.find(l => l.kind === kind) || {}).value;

test('V2 1: equal pieces — every class vs every class kills exactly 73.75 % (kill 295 · wound 39 · miss 45 · backfire 21 of 400)', () => {
  const T = { P: 'e5', N: 'e6', B: 'f6', R: 'd6', Q: 'd6' };
  for (const a of ['P', 'N', 'B', 'R', 'Q']) for (const d of ['P', 'N', 'B', 'R', 'Q']) {
    const s = m2([{ sq: 'd4', cls: a }], [{ sq: T[a], cls: d }]);
    const o = E.odds(s, 'd4', T[a]);
    assert.equal(o.mech, 'v2');
    assert.deepEqual(cnt(o), EVEN2, a + '→' + d);
    assert.equal(Math.round(o.hit * 400), 334, a + '→' + d + ' lands 83.5 %');
    assert.equal(o.atk.mod, 0); assert.equal(o.def.mod, 0);
    assert.deepEqual(o.dmg, { graze: 1, crit: 'ko' });
    assert.equal(Math.round(o.ko * 400), 295, 'a kill takes every heart of a fresh 3 ❤ piece');
  }
});

test('V2 2: bands — ≤ −14 backfire · −13…−9 miss · −8…−6 wound (graze) · ≥ −5 KILL (crit)', () => {
  const b = E._.bandOf2;
  const want = { '-19': 'backfire', '-14': 'backfire', '-13': 'miss', '-9': 'miss', '-8': 'graze', '-6': 'graze', '-5': 'crit', '0': 'crit', '19': 'crit' };
  Object.keys(want).forEach(m => assert.equal(b(+m), want[m], 'margin ' + m));
  // the resolver: forced faces land in the same bands with the V2 damage
  const s = m2([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'R' }]);
  const r = (fa, fd) => E.apply(s, A('d4', 'e5', { faces: [fa, fd] })).events.find(e => e.t === 'combat');
  assert.equal(r(1, 15).band, 'backfire'); assert.equal(r(1, 15).dmgAtt, 1);
  assert.equal(r(5, 15).band, 'miss');
  assert.equal(r(5, 12).band, 'graze'); assert.equal(r(5, 12).dmgDef, 1);
  assert.equal(r(10, 15).band, 'crit'); assert.equal(r(10, 15).killedDef, true); assert.equal(r(10, 15).dmgDef, 3);
});

test('V2 3: HP 3 for every piece, the King too (no extra DEF); Royal Armour: the first kill on the King leaves him on 1', () => {
  const s = E.newMatch({ tier: 'v4', mech: 'v2', seed: 3 });
  s.board.filter(Boolean).forEach(p => assert.equal(p.maxHp, 3, p.id));
  const k = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'K' }]);
  const o = E.odds(k, 'd4', 'd6');
  assert.equal(line(o, 'def', 'def'), undefined, 'no King DEF bonus in V2');
  assert.equal(o.def.mod, 0);
  assert.equal(Math.round(o.ko * 400), 0, 'the armoured King cannot be killed in one blow');
  const r0 = E.apply(k, A('d4', 'd6', { faces: [20, 1] }));
  const c = r0.events.find(e => e.t === 'combat');
  assert.equal(c.band, 'crit'); assert.equal(c.dmgDef, 2); assert.equal(c.armourCrack, 'def');
  assert.equal(at(r0.state, 'd6').hp, 1); assert.equal(at(r0.state, 'd6').armour, false);
  // armour spent: the next kill ends him
  const k2 = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'K', hp: 3, armour: false }]);
  assert.equal(Math.round(E.odds(k2, 'd4', 'd6').ko * 400), 295);
});

test('V2 4: XP = victim value / own value on a kill, a third of it on a blow; ranks at 1, 2, 4, 6, 9 … (§10 tuning); rank 3 = fame', () => {
  // V2 (docs/V2-mechanics.md §10): the spec's n(n+1)/2 curve was tuned to floor((r+1)²/4) after AI self-play (veterans too rare)
  assert.deepEqual([0, 0.99, 1, 1.99, 2, 3.99, 4, 5.99, 6, 9, 12, 16, 20, 25].map(E.rankOf), [0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 6, 7, 8, 9]);
  // pawn kills Queen: 9 XP → rank 5, famed (named) — and a Legend (rank ≥ 4) pawn is crowned a Queen on the spot
  let s = m2([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'Q' }]);
  let r = E.apply(s, A('d4', 'e5', { faces: [20, 1] }));
  let p = at(r.state, 'e5');
  assert.equal(p.xp, 9); assert.equal(p.rank, 5); assert.equal(p.fame, true); assert.equal(p.cls, 'Q');
  assert.ok(r.events.some(e => e.t === 'rank' && e.rank === 5) && r.events.some(e => e.t === 'fame'));
  assert.ok(E.pieceName(p).length > 0);
  // Queen kills pawn: 1/9; a graze from a Queen on a pawn: 1/27; a graze from a pawn on a Queen: 3
  s = m2([{ sq: 'd4', cls: 'Q' }], [{ sq: 'd6', cls: 'P' }]);
  assert.ok(Math.abs(at(E.apply(s, A('d4', 'd6', { faces: [20, 1] })).state, 'd6').xp - 1 / 9) < 1e-6);
  assert.ok(Math.abs(at(E.apply(s, A('d4', 'd6', { faces: [3, 10] })).state, 'd4').xp - 1 / 27) < 1e-6);
  s = m2([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'Q' }]);
  p = at(E.apply(s, A('d4', 'e5', { faces: [3, 10] })).state, 'd4');
  assert.equal(p.xp, 3); assert.equal(p.rank, 2); assert.equal(p.fame, false);
  // the rank is a +1 per rank attack line
  s = m2([{ sq: 'd4', cls: 'P', xp: 6 }], [{ sq: 'e5', cls: 'P' }]);
  assert.equal(line(E.odds(s, 'd4', 'e5'), 'atk', 'rank'), 4);
  // a backfire that kills the attacker is the defender's kill
  s = m2([{ sq: 'd4', cls: 'Q', hp: 1 }], [{ sq: 'd6', cls: 'P' }]);
  r = E.apply(s, A('d4', 'd6', { faces: [1, 20] }));
  assert.equal(at(r.state, 'd6').xp, 9);
});

test('V2 5: armour pips — a miss / backfire against a piece gives a pip, a landed blow shatters one; total D bonus ≤ +3', () => {
  let s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R' }]);
  let r = E.apply(s, A('d4', 'd6', { faces: [2, 15] }));
  assert.equal(at(r.state, 'd6').pips, 1);
  assert.ok(r.events.some(e => e.t === 'pips' && e.delta === 1));
  s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R', pips: 3 }]);
  assert.equal(at(E.apply(s, A('d4', 'd6', { faces: [2, 15] })).state, 'd6').pips, 3, 'pips stop at 3');
  assert.equal(at(E.apply(s, A('d4', 'd6', { faces: [5, 9] })).state, 'd6').pips, 2, 'a landed blow (wound) shatters one');
  let o = E.odds(s, 'd4', 'd6');
  assert.equal(o.def.mod, 3); assert.equal(line(o, 'def', 'pips'), 3);
  // the cap: pips 3 + Last stand 2 → +3
  s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'K', pips: 3, lsReady: true }]);
  s.board[ix(s, 'd6')].lsReady = true;
  o = E.odds(s, 'd4', 'd6');
  assert.equal(o.def.mod, 3); assert.equal(line(o, 'def', 'cap'), -2);
});

test('V2 6: Exposed — after a piece attacks it has −2 D until its own side\'s next turn', () => {
  let s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R' }, { sq: 'a5', cls: 'R' }]);
  s = E.apply(s, A('d4', 'd6', { faces: [2, 15] })).state;           // a miss: d4 stays and is exposed
  assert.equal(at(s, 'd4').exposed, true);
  const o = E.odds(s, 'd6', 'd4');
  assert.equal(line(o, 'def', 'exposed'), -2); assert.equal(o.def.mod, -2);
  s = E.apply(s, { type: 'move', from: 'a5', to: 'b5' }).state;      // p2 passes the turn back
  assert.equal(at(s, 'd4').exposed, false, 'cleared when p1\'s turn starts');
});

test('V2 7: Wounds +1 per missing heart · +2 vs a famed piece · bounty XP = the victim\'s rank', () => {
  let s = m2([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'N', hp: 1 }]);
  assert.equal(line(E.odds(s, 'd4', 'e5'), 'atk', 'wounds'), 2);
  s = m2([{ sq: 'd4', cls: 'N' }], [{ sq: 'e6', cls: 'R', xp: 5 }]);
  const o = E.odds(s, 'd4', 'e6');
  assert.equal(at(s, 'e6').fame, true);
  assert.equal(line(o, 'atk', 'fame'), 2);
  const r = E.apply(s, A('d4', 'e6', { faces: [20, 1] }));
  const k = at(r.state, 'e6');
  assert.ok(Math.abs(k.xp - (5 / 3 + 3)) < 1e-6, 'kill XP 5/3 + bounty 3 (the rank-3 victim)');
  assert.ok(r.events.some(e => e.t === 'slayer' && e.rank === 3));
  assert.equal(r.events.find(e => e.t === 'combat').v2.slayer.xp, 3);
});

test('V2 8: Grit +2 on the next attack after a miss / backfire, reset after it attacks', () => {
  let s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R' }, { sq: 'h1', cls: 'P' }]);
  s = E.apply(s, A('d4', 'd6', { faces: [2, 15] })).state;
  assert.equal(at(s, 'd4').grit, 2);
  s = E.apply(s, { type: 'move', from: 'h8', to: 'g8' }).state;
  assert.equal(line(E.odds(s, 'd4', 'd6'), 'atk', 'grit'), 2);
  s = E.apply(s, A('d4', 'd6', { faces: [2, 10] })).state;            // a wound (−8 +2 grit −1 pip = −7): grit spent
  assert.equal(at(s, 'd4').grit, 0);
});

test('V2 9: Last stand — a famed piece dropping to 1 ❤ gets +2 D for the next attack against it, once', () => {
  let s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R', xp: 4, hp: 2 }, { sq: 'b7', cls: 'P' }]);
  s = E.apply(s, A('d4', 'd6', { faces: [2, 12] })).state;           // a wound (−10 +2 fame +1 wounds = −7): 2 → 1 ❤
  const p = at(s, 'd6');
  assert.equal(p.hp, 1); assert.equal(p.lsReady, true); assert.equal(p.lsUsed, true);
  s = E.apply(s, { type: 'move', from: 'b7', to: 'b6' }).state;
  const o = E.odds(s, 'd4', 'd6');
  assert.equal(line(o, 'def', 'stand'), 2);
  s = E.apply(s, A('d4', 'd6', { faces: [2, 15] })).state;           // a miss: the stand is spent (pip earned)
  assert.equal(at(s, 'd6').lsReady, false);
});

test('V2 10: Cornered King — no safe square → attackers +2', () => {
  // h8 King boxed in by his own g8 / g7 / h7
  const s = m2([{ sq: 'h1', cls: 'R' }], [{ sq: 'h8', cls: 'K' }, { sq: 'g8', cls: 'N' }, { sq: 'g7', cls: 'P' }, { sq: 'h7', cls: 'P' }]);
  assert.equal(E.cornered(s, 'h8'), true);
  const s2 = m2([{ sq: 'h1', cls: 'R' }, { sq: 'g2', cls: 'P' }], [{ sq: 'h4', cls: 'K' }]);
  assert.equal(E.cornered(s2, 'h4'), false);
  const s3 = m2([{ sq: 'h1', cls: 'R' }, { sq: 'g1', cls: 'R' }], [{ sq: 'h5', cls: 'K' }, { sq: 'h6', cls: 'P' }, { sq: 'h4', cls: 'P' }]);
  assert.equal(E.cornered(s3, 'h5'), true, 'g4 g5 g6 struck by the g1 Rook, h4 / h6 blocked');
  const o = E.odds(s3, 'h1', 'h4');
  assert.equal(line(o, 'atk', 'cornered'), undefined, 'only against the King');
});

test('V2 11: gifts — one sword + one shield per category (pawns · R/B/N), never Q/K; sword = +1 rank (no fame), shield = 1 pip', () => {
  const s = E.newMatch({ tier: 'v4', mech: 'v2', seed: 9 });
  const g = { sword1: 'p1-e2', shield1: 'p1-d2', sword2: 'p1-g1', shield2: 'p1-a1' };
  assert.deepEqual(E.giftsValid(s, 'p1', g), { ok: true, errors: [] });
  assert.equal(E.giftsValid(s, 'p1', Object.assign({}, g, { sword2: 'p1-d1' })).errors[0].code, 'category', 'Queen');
  assert.equal(E.giftsValid(s, 'p1', Object.assign({}, g, { shield2: 'p1-e1' })).errors[0].code, 'category', 'King');
  assert.equal(E.giftsValid(s, 'p1', Object.assign({}, g, { sword1: 'p1-g1' })).errors[0].code, 'category', 'a knight is not cat 1');
  assert.equal(E.giftsValid(s, 'p1', Object.assign({}, g, { shield1: 'p2-e7' })).errors[0].code, 'enemy');
  assert.equal(E.giftsValid(s, 'p1', { sword1: 'e2' }).errors.filter(e => e.code === 'missing').length, 3);
  assert.equal(E.giftsValid(s, 'p1', Object.assign({}, g, { sword1: 'e2' })).ok, true, 'squares work too');
  const t = E.applyGifts(s, 'p1', g);
  assert.equal(at(t, 'e2').sword, 1); assert.equal(at(t, 'e2').rank, 0); assert.equal(at(t, 'e2').fame, false);
  assert.equal(at(t, 'd2').shield, 1); assert.equal(at(t, 'd2').pips, 1);
  assert.equal(at(t, 'a1').pips, 1); assert.equal(at(t, 'g1').sword, 1);
  assert.deepEqual(t.gifts.p1, g); assert.equal(at(s, 'e2').sword, 0, 'pure');
  assert.throws(() => E.applyGifts(t, 'p1', g), /gifts/);
  assert.throws(() => E.applyGifts(s, 'p1', Object.assign({}, g, { sword2: 'd1' })), /gifts/);
  assert.equal(E.giftsValid(E.newMatch({ tier: 'v4', seed: 9 }), 'p1', g).ok, false, 'V1: no gifts');
  assert.deepEqual(E.giftTargets(s, 'p2', 'sword2').sort(), ['b8', 'c8', 'f8', 'g8', 'a8', 'h8'].sort());
  // the sword is an attack line, the shield a defence line
  for (const side of ['p1', 'p2']) for (let seed = 1; seed < 40; seed++) {
    const a = E.autoGifts(s, side, seed), r = E.randomGifts(s, side, seed);
    assert.ok(E.giftsValid(s, side, a).ok, 'auto ' + side + seed); assert.ok(E.giftsValid(s, side, r).ok, 'random ' + side + seed);
    assert.deepEqual(E.autoGifts(s, side, seed), a); assert.deepEqual(E.randomGifts(s, side, seed), r);
  }
  const a = E.autoGifts(s, 'p2', 5);
  assert.ok(['N'].indexOf(s.board[s.board.findIndex(p => p && p.id === a.sword2)].cls) >= 0, 'sword on a knight');
  assert.ok(['R'].indexOf(s.board[s.board.findIndex(p => p && p.id === a.shield2)].cls) >= 0, 'shield on a rook');
});

test('V2 12: the Kings\' roll is seeded, ties are thrown again; cfg.first moves first and rounds still count right', () => {
  for (let seed = 0; seed < 300; seed++) {
    const r = E.firstRoll(seed);
    assert.deepEqual(E.firstRoll(seed), r);
    assert.notEqual(r.p1, r.p2);
    assert.equal(r.first, r.p1 > r.p2 ? 'p1' : 'p2');
    r.rolls.slice(0, -1).forEach(x => assert.equal(x[0], x[1], 'earlier throws were ties'));
    assert.deepEqual(r.rolls[r.rolls.length - 1], [r.p1, r.p2]);
  }
  assert.ok([...Array(300).keys()].some(k => E.firstRoll(k).rolls.length > 1), 'some seed ties first');
  let s = E.newMatch({ tier: 'v4', mech: 'v2', seed: 4, first: 'p2' });
  assert.equal(s.turn, 'p2'); assert.equal(s.round, 1);
  s = E.apply(s, { type: 'move', from: 'e7', to: 'e5' }).state;
  assert.equal(s.turn, 'p1'); assert.equal(s.round, 1);
  s = E.apply(s, { type: 'move', from: 'e2', to: 'e4' }).state;
  assert.equal(s.turn, 'p2'); assert.equal(s.round, 2);
  assert.equal(E.newMatch({ tier: 'v4', seed: 4 }).turn, 'p1');
});

test('V2 13: class skills — Ram ×2 · Volley no backfire, no move-in · Charge +1 after a leap · Banner +1 D · once per side per class', () => {
  // Ram: a hit deals 4
  let s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R' }]);
  assert.equal(E.skillReady2(s, 'd4', 'd6'), 'ram');
  let o = E.odds(s, 'd4', 'd6', { skill2: 'ram' });
  assert.deepEqual(o.dmg, { graze: 2, crit: 'ko' }); assert.equal(o.skill2, 'ram');
  let r = E.apply(s, A('d4', 'd6', { skill2: 'ram', faces: [3, 10] }));
  assert.equal(r.events.find(e => e.t === 'combat').dmgDef, 2);
  assert.equal(r.state.players.p1.sk2.R, true);
  assert.ok(r.events.some(e => e.t === 'skill2' && e.id === 'ram'));
  // once per match per side per class: the other rook cannot
  s = m2([{ sq: 'd4', cls: 'R' }, { sq: 'b3', cls: 'R' }], [{ sq: 'd6', cls: 'P' }, { sq: 'b6', cls: 'P' }]);
  s = E.apply(s, A('d4', 'd6', { skill2: 'ram', faces: [2, 15] })).state;
  s = E.apply(s, { type: 'move', from: 'h8', to: 'g8' }).state;
  assert.equal(E.skillReady2(s, 'b3', 'b6'), null);
  assert.throws(() => E.apply(s, A('b3', 'b6', { skill2: 'ram' })), /class skill/);
  // {super:true} is the same choice in V2 (the super row plumbing)
  s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R' }]);
  s.board[ix(s, 'd6')].hp = 2;
  r = E.apply(s, A('d4', 'd6', { super: true, faces: [3, 9] }));
  assert.equal(r.events.find(e => e.t === 'combat').dmgDef, 2, 'a wound ×2 on 2 ❤ = K.O.');
  assert.equal(r.events.find(e => e.t === 'combat').killedDef, true);
  // Volley: from range, no backfire, stays home on a K.O.
  s = m2([{ sq: 'c3', cls: 'B' }], [{ sq: 'f6', cls: 'P' }]);
  o = E.odds(s, 'c3', 'f6', { skill2: 'volley' });
  assert.equal(o.backfire, 0); assert.equal(o.ranged, true);
  r = E.apply(s, A('c3', 'f6', { skill2: 'volley', faces: [20, 1] }));
  assert.equal(at(r.state, 'c3').cls, 'B'); assert.equal(at(r.state, 'f6'), null);
  assert.equal(E.skillReady2(m2([{ sq: 'e5', cls: 'B' }], [{ sq: 'f6', cls: 'P' }]), 'e5', 'f6'), null, 'adjacent: no volley');
  // Charge needs a leap over a piece
  s = m2([{ sq: 'd4', cls: 'N' }], [{ sq: 'e6', cls: 'P' }]);
  assert.equal(E.skillReady2(s, 'd4', 'e6'), null);
  assert.equal(E.skillsFor(s, 'd4', 'e6')[1].why, 'noJump');
  s = m2([{ sq: 'd4', cls: 'N' }, { sq: 'd5', cls: 'P' }], [{ sq: 'e6', cls: 'P' }]);
  assert.equal(E.skillReady2(s, 'd4', 'e6'), 'charge');
  assert.deepEqual(E.odds(s, 'd4', 'e6', { skill2: 'charge' }).dmg, { graze: 2, crit: 'ko' });
  // Banner: friends next to the King +1 D until our next turn
  s = m2([{ sq: 'd4', cls: 'K' }, { sq: 'c4', cls: 'P' }], [{ sq: 'e5', cls: 'R' }, { sq: 'c7', cls: 'R' }]);
  r = E.apply(s, A('d4', 'e5', { skill2: 'banner', faces: [2, 15] }));
  assert.equal(at(r.state, 'c4').banner, true);
  assert.equal(line(E.odds(r.state, 'c7', 'c4'), 'def', 'banner'), 1);
  // the super row in V2 = plain + the class skill (no elixir)
  const rows = E.supersFor(m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R', hp: 2 }]), 'd4', 'd6');
  assert.deepEqual(rows.map(x => x.slot), ['plain', 'skill']);
  assert.equal(rows[1].id, 'ram'); assert.equal(rows[1].available, true); assert.equal(rows[1].cost, 0);
  assert.equal(rows[1].name.ru, 'Таран'); assert.ok(rows[1].delta.ko > 0);
  assert.deepEqual(E.skillsFor(m2([{ sq: 'd4', cls: 'Q' }], [{ sq: 'd6', cls: 'R' }]), 'd4', 'd6').map(x => x.slot), ['plain'], 'Queen: none');
});

test('V2 14: Spear wall — a defending pawn next to a friendly pawn gets +2 D, automatically, once per side', () => {
  let s = m2([{ sq: 'd4', cls: 'R' }, { sq: 'a3', cls: 'R' }], [{ sq: 'd6', cls: 'P' }, { sq: 'c6', cls: 'P' }, { sq: 'a6', cls: 'P' }, { sq: 'b6', cls: 'P' }]);
  let o = E.odds(s, 'd4', 'd6');
  assert.equal(line(o, 'def', 'spear'), 2); assert.equal(o.spear, true);
  s = E.apply(s, A('d4', 'd6', { faces: [2, 15] })).state;
  assert.equal(s.players.p2.sk2.P, true);
  s = E.apply(s, { type: 'move', from: 'h8', to: 'g8' }).state;
  assert.equal(line(E.odds(s, 'a3', 'a6'), 'def', 'spear'), undefined, 'spent');
});

test('V2 15: no elixir in V2 (no special, no bar); lessons are always V1', () => {
  const s = E.newMatch({ tier: 'v4', mech: 'v2', seed: 1 });
  assert.equal(E.elixir(s, 'p1'), 0); assert.equal(E.canSpecial(s, 'p1'), false);
  const t = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R' }]);
  assert.throws(() => E.apply(t, A('d4', 'd6', { special: true })), /elixir/);
  assert.equal(E.newMatch({ tier: 'v4', mech: 'v2', mode: 'lesson', seed: 1 }).cfg.mech, 'v1');
  assert.equal(E.mech(s), 'v2'); assert.equal(E.mech(E.newMatch({ tier: 'v4', seed: 1 })), 'v1');
});

test('V2 16: V1 is unchanged without cfg.mech — V1 numbers, no V2 fields, elixir on', () => {
  const s = E.newMatch({ tier: 'v4', seed: 41, setup: { p1: [{ sq: 'd4', cls: 'P' }, { sq: 'a1', cls: 'K' }], p2: [{ sq: 'e5', cls: 'P' }, { sq: 'h8', cls: 'K' }] } });
  const o = E.odds(s, 'd4', 'e5');
  assert.deepEqual(cnt(o), { backfire: 21, miss: 84, graze: 124, hit: 51, heavy: 42, crit: 78 });
  assert.equal(o.mech, undefined);
  assert.equal(at(s, 'd4').maxHp, 2); assert.equal(at(s, 'd4').xp, undefined);
  assert.equal(s.mech, undefined); assert.equal(s.first, undefined);
  const r = E.apply(s, A('d4', 'e5', { faces: [20, 1] }));
  assert.equal(at(r.state, 'e5').stars, 1);
  assert.equal(E.newMatch({ tier: 'v4', seed: 1 }).players.p1.elixir > 0, true);
});

test('V2 17: the V2 state survives a JSON save / restore (piece fields, skills used, gifts, first)', () => {
  let s = E.newMatch({ tier: 'v4', mech: 'v2', seed: 12, first: 'p2' });
  s = E.applyGifts(s, 'p1', E.autoGifts(s, 'p1', 3));
  s = E.applyGifts(s, 'p2', E.autoGifts(s, 'p2', 4));
  s = E.apply(s, { type: 'move', from: 'd7', to: 'd5' }).state;
  s = E.apply(s, { type: 'move', from: 'e2', to: 'e4' }).state;
  s = E.apply(s, A('d5', 'e4', { faces: [2, 15] })).state;
  const j = JSON.parse(JSON.stringify(s));
  assert.deepEqual(j.board.filter(Boolean).map(p => [p.id, p.xp, p.rank, p.pips, p.sword, p.shield, p.grit, p.exposed]),
    s.board.filter(Boolean).map(p => [p.id, p.xp, p.rank, p.pips, p.sword, p.shield, p.grit, p.exposed]));
  assert.deepEqual(j.gifts, s.gifts); assert.equal(j.first, 'p2'); assert.equal(j.mech, 'v2');
  assert.deepEqual(E.odds(j, 'e4', 'd5'), E.odds(s, 'e4', 'd5'));
  const c = E.clone(j);
  assert.deepEqual(c.gifts, s.gifts); assert.deepEqual(c.players.p1.sk2, s.players.p1.sk2);
});

test('V2 18: combat4(…, {v2:true}) and outcomes() reflect V2 exactly', () => {
  const t = E.combat4({ cls: 'Q', hp: 3 }, { cls: 'P', hp: 3 }, { v2: true });
  assert.deepEqual(t.counts, { backfire: 21, miss: 45, graze: 39, hit: 0, heavy: 0, crit: 295 });
  const k = E.combat4({ cls: 'R', hp: 3, rank: 1 }, { cls: 'K', hp: 3, pips: 3 }, { v2: true, skill2: 'ram' });
  assert.equal(k.atkMod, 1); assert.equal(k.defMod, 3);
  const s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R' }]);
  const rows = E.outcomes(s, 'd4', 'd6');
  let n = 0;
  rows.forEach(r => {
    n += r.n;
    const st = E.apply(s, A('d4', 'd6', { faces: r.rep.slice() })).state;
    const hp = id => { const p = st.board.find(q => q && q.id === id); return p ? p.hp : 0; };
    assert.equal(hp(at(s, 'd6').id), r.defHp); assert.equal(hp(at(s, 'd4').id), r.attHp);
  });
  assert.equal(n, 400);
});

test('V2 19: cfg.gifts places both sides\' gifts at newMatch (same pieces as applyGifts); bad cfg.gifts throws', () => {
  const s0 = E.newMatch({ tier: 'v4', mech: 'v2', seed: 21 });
  const g1 = E.autoGifts(s0, 'p1', 8), g2 = E.randomGifts(s0, 'p2', 9);
  const a = E.applyGifts(E.applyGifts(s0, 'p1', g1), 'p2', g2);
  const b = E.newMatch({ tier: 'v4', mech: 'v2', seed: 21, gifts: { p1: g1, p2: g2 } });
  assert.deepEqual(b.gifts, a.gifts);
  assert.deepEqual(b.board.map(p => p && [p.sword, p.shield, p.pips]), a.board.map(p => p && [p.sword, p.shield, p.pips]));
  assert.throws(() => E.newMatch({ tier: 'v4', mech: 'v2', seed: 21, gifts: { p1: Object.assign({}, g1, { sword1: 'd1' }) } }), /gifts/);
});
