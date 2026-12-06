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
  assert.strictEqual(at(s, 'e2').hp, 2); assert.strictEqual(at(s, 'e1').hp, 2, 'owner round 2: the King has the same 2 HP'); assert.strictEqual(at(s, 'd1').hp, 2);
  assert.strictEqual(E.mech(E.newMatch({ tier: 'v4', mech: 'v2', seed: 1 })), 'v2');
  assert.strictEqual(E.mech(E.newMatch({ tier: 'v4', seed: 1 })), 'v1');
  assert.strictEqual(E.newMatch({ tier: 'v4', mech: 'v3', seed: 1, mode: 'lesson' }).cfg.mech, 'v1');
  assert.strictEqual(E.newMatch({ tier: 'v4', mech: 'v2', seed: 1 }).m3, undefined);
});

test('m3 §14.1 (owner 2026-12-06 «higher total wins»): exact 400-pair bands — chess = brawl 28/92/70/210; margin edges 0 / −4 / −5 / −12 / −13', function () {
  const s = duel();
  let o = E.odds(s, 'd4', 'e6');
  // margin ≥ 0 → K.O. (k ≥ 0: 210) · −1…−4 → wound (16+17+18+19 = 70) · −5…−12 → miss (8+…+15 = 92) · ≤ −13 → backfire (1+…+7 = 28)
  assert.deepStrictEqual([n400(o.kinds.backfire), n400(o.kinds.none), n400(o.kinds.wound), n400(o.kinds.ko)], [28, 92, 70, 210]);
  assert.strictEqual(o.mech, 'v3'); assert.strictEqual(o.m3.ko, CM.KO.chess); assert.strictEqual(CM.KO.chess, 0);
  phase(s, 'brawl');
  o = E.odds(s, 'd4', 'e6');
  assert.deepStrictEqual([n400(o.kinds.backfire), n400(o.kinds.none), n400(o.kinds.wound), n400(o.kinds.ko)], [28, 92, 70, 210]);
  assert.strictEqual(o.m3.ko, CM.KO.brawl); assert.strictEqual(CM.KO.brawl, 0);
  // the band edges on real rolls: a tie is a K.O.; losing by 4 still wounds, by 5 misses, by 12 misses, by 13 backfires
  [[1, 'crit'], [0, 'crit'], [-1, 'graze'], [-4, 'graze'], [-5, 'miss'], [-12, 'miss'], [-13, 'backfire'], [-19, 'backfire']].forEach(function (row) {
    const ev = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', faces: facesFor(row[0], o.mod) }).events.find(function (e) { return e.t === 'combat'; });
    assert.strictEqual(ev.band, row[1], 'margin ' + row[0]);
  });
  // against a 1-HP piece a wound is a K.O. too: 70 % (280) in both phases
  at(s, 'e6').hp = 1;
  assert.strictEqual(n400(E.odds(s, 'd4', 'e6').kinds.ko), 280);
  phase(s, 'chess');
  assert.strictEqual(n400(E.odds(s, 'd4', 'e6').kinds.ko), 280);
});

test('m3 §14.1 (round 5): Recruit need 4/7/7/9/12 → 136/91/91/66/36 (backfire ≤ −12: 36), super K.O. 322, the ±6 cap 105 / 309', function () {
  const s = phase(duel(), 'recruit');
  assert.strictEqual(E.m3.recruitOdds(s, 'd4', 'e5'), null);              // empty square
  [['P', 136, 4], ['N', 91, 7], ['B', 91, 7], ['R', 66, 9], ['Q', 36, 12]].forEach(function (row) {
    const t = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'f5', cls: row[0] }] }), 'recruit');
    const o = E.m3.recruitOdds(t, 'd4', 'f5');
    assert.strictEqual(o.need, row[2], row[0]); assert.strictEqual(o.counts.ok, row[1], row[0]); assert.strictEqual(o.counts.backfire, 36, row[0]);
  });
  // the super: +3, no backfire, any landed blow (margin ≥ −4, so k ≥ −7) K.Os → 400 − (1+…+12) = 322 in an even fight
  const su = E.odds(s, 'd4', 'e6', { super: true });
  assert.strictEqual(n400(su.kinds.ko), 322); assert.strictEqual(su.kinds.backfire, 0);
  // +8 raw (rank 3 attacker +3, Bound −2 D, Cursed −3 D) is held to +6 → K.O. on k ≥ −6: 400 − (1+…+13) = 309
  const c = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N', wins: 3 }], p2: [K2, { sq: 'e6', cls: 'N' }] }), 'brawl');
  at(c, 'e6').m3.st.bound = true; at(c, 'e6').m3.st.curse = true;
  const oc = E.odds(c, 'd4', 'e6');
  assert.strictEqual(oc.mod, 6); assert.strictEqual(oc.rawMod, 8); assert.strictEqual(n400(oc.kinds.ko), 309);
  assert.ok(oc.atk.lines.some(function (l) { return l.kind === 'cap' && l.value === -2; }));
  // −6: the attacker mired (−2) and in fog... fog −3 on the actor's tile, the defender a rank-5 hero (+1 D) → K.O. on k ≥ 6: 1+…+14 = 105
  const m = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N', wins: 5 }] }), 'brawl');
  at(m, 'e6').fame = false;                                                // (no bounty here: the cap line alone)
  zone(m, 'storm', ['d4']); zone(m, 'fog', ['e6']);
  const om = E.odds(m, 'd4', 'e6');
  assert.strictEqual(om.mod, -6); assert.strictEqual(n400(om.kinds.ko), 105);
});

test('m3 §2: the modifier table (rank A, rank-5 D, cornered King, Spear wall, Banner, Charge, mired, fog, bound, curse)', function () {
  const r = mk({ p1: [K1, { sq: 'd4', cls: 'N', wins: 1 }, { sq: 'c4', cls: 'N', wins: 2 }, { sq: 'b4', cls: 'N', wins: 4 }], p2: [K2, { sq: 'e6', cls: 'N' }] });
  // b4 cannot reach e6; use rank lines through odds on reachable pairs only
  assert.strictEqual(E.odds(r, 'd4', 'e6').atk.mod, 1);
  const s = mk({ p1: [K1, { sq: 'd4', cls: 'N', wins: 4 }], p2: [K2, { sq: 'e6', cls: 'N', wins: 5 }] });
  assert.strictEqual(E.odds(s, 'd4', 'e6').atk.mod, 6, 'round 5: a named veteran (rank ≥ 3) is hit at +2 (Bounty)');
  assert.ok(E.odds(s, 'd4', 'e6').atk.lines.some(function (l) { return l.kind === 'fame' && l.value === CM.BOUNTY.atk; }));
  at(s, 'e6').fame = false;
  const o = E.odds(s, 'd4', 'e6');
  assert.strictEqual(o.atk.mod, 4, 'round 3: rank 4 gives +4 A (+1 per rank, like V2)');
  assert.deepStrictEqual(o.atk.lines.filter(function (l) { return l.kind === 'rank'; }).map(function (l) { return l.value; }), [4], 'the battle window shows «Rank +4»');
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
  zone(z, 'storm', ['e6']);
  assert.strictEqual(E.odds(z, 'd4', 'e6').def.mod, -2);
  const z2 = mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N' }] });
  zone(z2, 'fog', ['d4']);
  assert.strictEqual(E.odds(z2, 'd4', 'e6').atk.mod, -3);
  // Banner: +1 D to a friend next to the King (set by the King's skill) — read from p.m3.banner
  at(b, 'e6').m3.st.curse = false; at(b, 'e6').m3.banner = true;
  assert.strictEqual(E.odds(b, 'd4', 'e6').def.mod, 1);
});

test('m3 §14.4 (owner 2026-12-05): the King — 2 HP, no Royal Armour; every landed blow takes 1 — never killed by one hit', function () {
  const s = phase(mk({ p1: [K1, { sq: 'e4', cls: 'R' }, { sq: 'd4', cls: 'N' }], p2: [{ sq: 'e7', cls: 'K' }, { sq: 'a7', cls: 'P' }] }), 'brawl');
  const K = at(s, 'e7');
  assert.strictEqual(K.hp, 2); assert.strictEqual(K.maxHp, 2); assert.strictEqual(K.armour, false);
  assert.strictEqual(CM.KING.hp, 2); assert.strictEqual(CM.KING.like, false);
  // a wound band (lose by 1–4): 1
  const ctx = E.odds(s, 'e4', 'e7');
  let r = E.apply(s, { type: 'attack', from: 'e4', to: 'e7', faces: facesFor(-2, ctx.mod) });
  assert.strictEqual(r.events.find(function (e) { return e.t === 'combat'; }).band, 'graze');
  assert.strictEqual(at(r.state, 'e7').hp, 1);
  // a K.O. band takes only 1 from a fresh King — he survives; a second landed blow ends the match (regicide)
  r = E.apply(s, { type: 'attack', from: 'e4', to: 'e7', faces: [20, 1] });
  const cv = r.events.find(function (e) { return e.t === 'combat'; });
  assert.strictEqual(cv.band, 'crit'); assert.ok(!cv.killedDef); assert.ok(!r.state.over);
  assert.strictEqual(at(r.state, 'e7').hp, 1);
});

test('m3 §14.4 (owner round 2): two landed wounds kill a fresh King, like any piece', function () {
  let s = phase(mk({ p1: [K1, { sq: 'e4', cls: 'R' }], p2: [{ sq: 'e7', cls: 'K' }, { sq: 'a7', cls: 'P' }] }), 'brawl');
  const hp = [];
  for (let k = 0; k < 3 && !s.over; k++) {
    const ctx = E.odds(s, 'e4', 'e7');
    s = E.apply(s, { type: 'attack', from: 'e4', to: 'e7', faces: facesFor(-2, ctx.mod) }).state;   // a wound (lose by 1–4)
    hp.push(s.over ? 0 : at(s, 'e7').hp);
    if (s.over) break;
    s = E.apply(s, { type: 'move', from: ['a7', 'a6'][k], to: ['a6', 'a5'][k] }).state;
  }
  assert.deepStrictEqual(hp, [1, 0]);
  assert.ok(s.over && s.over.reason === 'regicide');
});

test('m3 §14.10: class skills — Volley (no backfire, K.O. margin +3 in both phases, stays), Ram, Charge', function () {
  const s = mk({ p1: [K1, { sq: 'c3', cls: 'B' }], p2: [K2, { sq: 'f6', cls: 'N' }] });
  assert.strictEqual(E.m3.skillReady(s, 'c3', 'f6'), 'volley');
  let o = E.odds(s, 'c3', 'f6', { skill2: 'volley' });
  assert.strictEqual(o.kinds.backfire, 0); assert.strictEqual(o.m3.ko, CM.KO.chess + CM.VOLLEY_KO);
  phase(s, 'brawl');
  o = E.odds(s, 'c3', 'f6', { skill2: 'volley' });
  // K.O. on margin ≥ +3 (k ≥ 3: 17+…+1 = 153); no backfire, so the 28 backfire pairs are misses
  assert.strictEqual(o.m3.ko, CM.KO.brawl + CM.VOLLEY_KO); assert.strictEqual(o.m3.ko, 3); assert.strictEqual(n400(o.kinds.ko), 153);
  assert.strictEqual(o.kinds.backfire, 0); assert.strictEqual(n400(o.kinds.none), 120);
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
  assert.strictEqual(or.kinds.wound, 0); assert.strictEqual(n400(or.kinds.ko), 280);           // landed = margin ≥ −4: 210 + 70
});

test('m3 §6: the elixir super — locked in the chess minute, costs 5, +3 A, no backfire, a landed blow K.Os (King 2)', function () {
  const s = mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N' }] });
  s.players.p1.elixir = 5;
  assert.throws(function () { E.apply(s, { type: 'attack', from: 'd4', to: 'e6', super: true }); }, /locked/);
  phase(s, 'brawl');
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', super: true, faces: facesFor(-3, 3) });   // the wound band (lose by 1–4) with the +3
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
