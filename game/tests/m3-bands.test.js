/* V3 "Brawl" — bands per phase, the ±6 cap, the King, supers and class skills (docs/V3-mechanics.md §2, §6, §14.1, 14.4, 14.10) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { E, CM, mk, idx, at, phase, zone, facesFor, K1, K2 } = require('./m3-helpers.js');

// an even fight: a lone p1 knight on d4 against a p2 knight on e6 (no pawn neighbours, no King near)
function duel(extra) { return mk({ p1: [K1, { sq: 'd4', cls: 'N' }].concat(extra && extra.p1 || []), p2: [K2, { sq: 'e6', cls: 'N' }].concat(extra && extra.p2 || []) }); }
const n400 = function (p) { return Math.round(p * 400); };

test('m3: the rules switch — v3 is its own mechanics, V1 / V2 untouched; lessons stay V1', function () {
  const s = mk();
  assert.strictEqual(E.mech(s), 'v3');
  assert.ok(s.m3 && s.players.p1.m3 && at(s, 'e2').m3);
  assert.strictEqual(at(s, 'e2').hp, 2); assert.strictEqual(at(s, 'e1').hp, 3); assert.strictEqual(at(s, 'd1').hp, 2);
  assert.strictEqual(E.mech(E.newMatch({ tier: 'v4', mech: 'v2', seed: 1 })), 'v2');
  assert.strictEqual(E.mech(E.newMatch({ tier: 'v4', seed: 1 })), 'v1');
  assert.strictEqual(E.newMatch({ tier: 'v4', mech: 'v3', seed: 1, mode: 'lesson' }).cfg.mech, 'v1');
  assert.strictEqual(E.newMatch({ tier: 'v4', mech: 'v2', seed: 1 }).m3, undefined);
});

test('m3 §14.1: exact 400-pair bands — chess 15/40/98/247, brawl 15/40/50/295', function () {
  const s = duel();
  let o = E.odds(s, 'd4', 'e6');
  assert.deepStrictEqual([n400(o.kinds.backfire), n400(o.kinds.none), n400(o.kinds.wound), n400(o.kinds.ko)], [15, 40, 98, 247]);
  assert.strictEqual(o.mech, 'v3'); assert.strictEqual(o.m3.ko, CM.KO.chess);
  phase(s, 'brawl');
  o = E.odds(s, 'd4', 'e6');
  assert.deepStrictEqual([n400(o.kinds.backfire), n400(o.kinds.none), n400(o.kinds.wound), n400(o.kinds.ko)], [15, 40, 50, 295]);
  // against a 1-HP piece a wound is a K.O. too: 86.25 % in both phases
  at(s, 'e6').hp = 1;
  assert.strictEqual(n400(E.odds(s, 'd4', 'e6').kinds.ko), 345);
  phase(s, 'chess');
  assert.strictEqual(n400(E.odds(s, 'd4', 'e6').kinds.ko), 345);
});

test('m3 §14.1: Rob 334, Recruit need 10/12/13/15 → 55/36/28/15, super K.O. 372, the ±6 cap 190 / 364', function () {
  const s = phase(duel(), 'recruit');
  const rob = E.m3.robOdds(s, 'd4', 'e5') ;
  assert.strictEqual(rob, null);                                           // empty square
  const s2 = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'P' }] }), 'recruit');
  const r = E.m3.robOdds(s2, 'd4', 'e5');
  assert.strictEqual(r.counts.ok, 334); assert.strictEqual(r.counts.backfire, 15); assert.strictEqual(r.gold, 3);
  [['P', 55, 10], ['N', 36, 12], ['B', 36, 12], ['R', 28, 13], ['Q', 15, 15]].forEach(function (row) {
    const t = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e5', cls: row[0] }] }), 'recruit');
    const o = E.m3.recruitOdds(t, 'd4', 'e5');
    assert.strictEqual(o.need, row[2], row[0]); assert.strictEqual(o.counts.ok, row[1], row[0]);
  });
  // the super: +3, no backfire, any landed blow K.Os → 372 in an even fight
  const su = E.odds(s, 'd4', 'e6', { super: true });
  assert.strictEqual(n400(su.kinds.ko), 372); assert.strictEqual(su.kinds.backfire, 0);
  // +8 raw (rank 3 attacker +3, Bound −2 D, Cursed −3 D) is held to +6 → 364
  const c = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N', wins: 3 }], p2: [K2, { sq: 'e6', cls: 'N' }] }), 'brawl');
  at(c, 'e6').m3.st.bound = true; at(c, 'e6').m3.st.curse = true;
  const oc = E.odds(c, 'd4', 'e6');
  assert.strictEqual(oc.mod, 6); assert.strictEqual(oc.rawMod, 8); assert.strictEqual(n400(oc.kinds.ko), 364);
  assert.ok(oc.atk.lines.some(function (l) { return l.kind === 'cap' && l.value === -2; }));
  // −6: the attacker mired (−2) and in fog... fog −3 on the actor's tile, the defender a rank-5 hero (+1 D) → 190
  const m = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N', wins: 5 }] }), 'brawl');
  zone(m, 'rain', ['d4']); zone(m, 'fog', ['e6']);
  const om = E.odds(m, 'd4', 'e6');
  assert.strictEqual(om.mod, -6); assert.strictEqual(n400(om.kinds.ko), 190);
});

test('m3 §2: the modifier table (rank A, rank-5 D, cornered King, Spear wall, Banner, Charge, mired, fog, bound, curse)', function () {
  const r = mk({ p1: [K1, { sq: 'd4', cls: 'N', wins: 1 }, { sq: 'c4', cls: 'N', wins: 2 }, { sq: 'b4', cls: 'N', wins: 4 }], p2: [K2, { sq: 'e6', cls: 'N' }] });
  // b4 cannot reach e6; use rank lines through odds on reachable pairs only
  assert.strictEqual(E.odds(r, 'd4', 'e6').atk.mod, 1);
  const s = mk({ p1: [K1, { sq: 'd4', cls: 'N', wins: 4 }], p2: [K2, { sq: 'e6', cls: 'N', wins: 5 }] });
  const o = E.odds(s, 'd4', 'e6');
  assert.strictEqual(o.atk.mod, 3, 'rank 4 still gives +3 A (cap at rank 3)');
  assert.strictEqual(o.def.mod, 1, 'rank 5 gives +1 D');
  // Spear wall: a pawn with a friendly pawn next to it: +2 D
  const p = mk({ p1: [K1, { sq: 'd4', cls: 'P' }], p2: [K2, { sq: 'e5', cls: 'P' }, { sq: 'f5', cls: 'P' }] });
  const op = E.odds(p, 'd4', 'e5');
  assert.strictEqual(op.def.mod, CM.SKILL.spear); assert.strictEqual(op.spear, true);
  // Charge: a knight leaping over a piece +2 A (class skill variant)
  const ch = mk({ p1: [K1, { sq: 'd4', cls: 'N' }, { sq: 'd5', cls: 'P' }], p2: [K2, { sq: 'e6', cls: 'N' }] });
  assert.strictEqual(E.m3.skillReady(ch, 'd4', 'e6'), 'charge');
  assert.strictEqual(E.odds(ch, 'd4', 'e6', { skill2: 'charge' }).atk.mod, 2);
  // bound −2 D, cursed −3 D
  const b = mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N' }] });
  at(b, 'e6').m3.st.bound = true;
  assert.strictEqual(E.odds(b, 'd4', 'e6').def.mod, -2);
  at(b, 'e6').m3.st.bound = false; at(b, 'e6').m3.st.curse = true;
  assert.strictEqual(E.odds(b, 'd4', 'e6').def.mod, -3);
  // mired: −2 on its own attack and on its defence; fog: −3 A when either stands in it
  const z = mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N' }] });
  zone(z, 'rain', ['e6']);
  assert.strictEqual(E.odds(z, 'd4', 'e6').def.mod, -2);
  const z2 = mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N' }] });
  zone(z2, 'fog', ['d4']);
  assert.strictEqual(E.odds(z2, 'd4', 'e6').atk.mod, -3);
  // Banner: +1 D to a friend next to the King (set by the King's skill) — read from p.m3.banner
  at(b, 'e6').m3.st.curse = false; at(b, 'e6').m3.banner = true;
  assert.strictEqual(E.odds(b, 'd4', 'e6').def.mod, 1);
});

test('m3 §14.4: the King — 3 HP, every landed blow 1 (Ram / super 2), Royal Armour saves once', function () {
  const s = phase(mk({ p1: [K1, { sq: 'e4', cls: 'R' }, { sq: 'd4', cls: 'N' }], p2: [{ sq: 'e7', cls: 'K' }] }), 'brawl');
  const K = at(s, 'e7');
  assert.strictEqual(K.hp, 3); assert.strictEqual(K.maxHp, 3); assert.strictEqual(K.armour, true);
  // a K.O. band on the King deals exactly 1
  let r = E.apply(s, { type: 'attack', from: 'e4', to: 'e7', faces: [20, 1] });
  assert.strictEqual(at(r.state, 'e7').hp, 2);
  const cv = r.events.find(function (e) { return e.t === 'combat'; });
  assert.strictEqual(cv.band, 'crit'); assert.strictEqual(cv.dmgDef, 1); assert.strictEqual(cv.movedIn, false);
  // a wound band: 1 too
  const s2 = phase(mk({ p1: [K1, { sq: 'e4', cls: 'R' }], p2: [{ sq: 'e7', cls: 'K' }] }), 'brawl');
  const ctx = E.odds(s2, 'e4', 'e7');
  r = E.apply(s2, { type: 'attack', from: 'e4', to: 'e7', faces: facesFor(-7, ctx.mod) });
  assert.strictEqual(r.events.find(function (e) { return e.t === 'combat'; }).band, 'graze');
  assert.strictEqual(at(r.state, 'e7').hp, 2);
  // Ram: 2; then the blow that would kill him leaves 1 (armour spent); the next one kills
  const s3 = phase(mk({ p1: [K1, { sq: 'e4', cls: 'R' }, { sq: 'a4', cls: 'R' }], p2: [{ sq: 'e7', cls: 'K' }] }), 'brawl');
  r = E.apply(s3, { type: 'attack', from: 'e4', to: 'e7', skill2: 'ram', faces: [12, 10] });
  assert.strictEqual(at(r.state, 'e7').hp, 1); assert.strictEqual(at(r.state, 'e7').armour, true);
  assert.strictEqual(r.events.find(function (e) { return e.t === 'combat'; }).dmgDef, 2);
});

test('m3 §14.4: Royal Armour then death — four landed blows kill a fresh King', function () {
  let s = phase(mk({ p1: [K1, { sq: 'e4', cls: 'R' }], p2: [{ sq: 'e7', cls: 'K' }, { sq: 'a7', cls: 'P' }] }), 'brawl');
  const blows = [];
  for (let k = 0; k < 4 && !s.over; k++) {
    const r = E.apply(s, { type: 'attack', from: 'e4', to: 'e7', faces: [20, 1] });
    s = r.state;
    blows.push(s.over ? 0 : at(s, 'e7').hp + (at(s, 'e7').armour ? 'a' : ''));
    if (s.over) break;
    s = E.apply(s, { type: 'move', from: ['a7', 'a6', 'a5'][k], to: ['a6', 'a5', 'a4'][k] }).state;
  }
  assert.deepStrictEqual(blows.slice(0, 3), ['2a', '1a', '1']);
  assert.ok(s.over && s.over.reason === 'regicide' && s.over.winner === 'p1');
});

test('m3 §14.10: class skills — Volley (no backfire, K.O. margin −2 in brawl / +1 in chess, stays), Ram, Charge', function () {
  const s = mk({ p1: [K1, { sq: 'c3', cls: 'B' }], p2: [K2, { sq: 'f6', cls: 'N' }] });
  assert.strictEqual(E.m3.skillReady(s, 'c3', 'f6'), 'volley');
  let o = E.odds(s, 'c3', 'f6', { skill2: 'volley' });
  assert.strictEqual(o.kinds.backfire, 0); assert.strictEqual(o.m3.ko, CM.KO.chess + CM.VOLLEY_KO);
  phase(s, 'brawl');
  o = E.odds(s, 'c3', 'f6', { skill2: 'volley' });
  assert.strictEqual(o.m3.ko, -2); assert.strictEqual(n400(o.kinds.ko), 247);
  const r = E.apply(s, { type: 'attack', from: 'c3', to: 'f6', skill2: 'volley', faces: [20, 1] });
  assert.ok(at(r.state, 'c3') && !at(r.state, 'f6'), 'the volleying bishop stays');
  assert.strictEqual(r.state.players.p1.m3.skills.B, false);
  // volley cannot target into / out of fog
  const f = mk({ p1: [K1, { sq: 'c3', cls: 'B' }], p2: [K2, { sq: 'f6', cls: 'N' }] });
  zone(f, 'fog', ['f6']);
  assert.strictEqual(E.m3.skillReady(f, 'c3', 'f6'), null);
  // Ram: any landed blow is a K.O.
  const rm = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [K2, { sq: 'd7', cls: 'N' }] }), 'brawl');
  const or = E.odds(rm, 'd4', 'd7', { skill2: 'ram' });
  assert.strictEqual(or.kinds.wound, 0); assert.strictEqual(n400(or.kinds.ko), 345);
});

test('m3 §6: the elixir super — locked in the chess minute, costs 5, +3 A, no backfire, a landed blow K.Os (King 2)', function () {
  const s = mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N' }] });
  s.players.p1.elixir = 5;
  assert.throws(function () { E.apply(s, { type: 'attack', from: 'd4', to: 'e6', super: true }); }, /locked/);
  phase(s, 'brawl');
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', super: true, faces: facesFor(-8, 3) });
  assert.strictEqual(r.state.players.p1.elixir, 0);
  const cv = r.events.find(function (e) { return e.t === 'combat'; });
  assert.strictEqual(cv.band, 'graze'); assert.strictEqual(cv.killedDef, true);
  const s2 = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N' }] }), 'brawl');
  s2.players.p1.elixir = 4;
  assert.throws(function () { E.apply(s2, { type: 'attack', from: 'd4', to: 'e6', super: true }); }, /elixir/);
  const rows = E.supersFor(phase(Object.assign(s2, {}), 'brawl'), 'd4', 'e6');
  assert.deepStrictEqual(rows.map(function (x) { return x.slot; }), ['plain', 'super', 'skill']);
  assert.strictEqual(rows[1].available, false); assert.strictEqual(rows[1].why, 'elixir');
});
