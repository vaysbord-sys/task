/* V4 "Wheels" (docs/V3-mechanics.md §14): V3 rules, a battle = two wheels of fortune (attack types × defence types → MATRIX).
   The matrix, the tuned odds of an even fight, rank / wounded / Special, determinism of the stored stops, outcomes() reps. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const BC = require('./load.js');
const E = BC.engine, D = BC.data, CM4 = D.COMBAT_M4;
const H = require('./m3-helpers.js');
const mk4 = (setup, extra) => H.mk(setup, Object.assign({ mech: 'v4' }, extra || {}));
const duel = (p1, p2) => mk4({ p1: [{ sq: 'e1', cls: 'K' }, Object.assign({ sq: 'd4', cls: 'N' }, p1 || {})], p2: [{ sq: 'e8', cls: 'K' }, Object.assign({ sq: 'e6', cls: 'N' }, p2 || {})] });

test('m4 1: the matrix is the owner\'s design', () => {
  const M = CM4.MATRIX;
  assert.deepStrictEqual(M.crush, { block: 'ko', dodge: 'miss', parry: 'wound', open: 'ko' });
  assert.deepStrictEqual(M.slash, { block: 'blocked', dodge: 'wound', parry: 'counter', open: 'ko' });
  assert.deepStrictEqual(M.feint, { block: 'wound', dodge: 'ko', parry: 'miss', open: 'ko' });
  Object.keys(M.special).forEach(k => assert.strictEqual(M.special[k], 'ko'));
  assert.strictEqual(E.mech(duel()), 'v4');
  assert.ok(E.m3.on(duel()) && E.m3.m4(duel()), 'V4 runs on the V3 rules');
});

test('m4 2: an even fight lands ~70 % and K.Os 45–55 %', () => {
  const s = duel(), o = E.odds(s, 'd4', 'e6', {});
  const land = o.ko + o.wound;
  assert.ok(land >= 0.66 && land <= 0.75, 'land ' + land);
  assert.ok(o.ko >= 0.45 && o.ko <= 0.55, 'ko ' + o.ko);
  const sum = E.outcomes(s, 'd4', 'e6', {}).reduce((a, r) => a + r.p, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
});

test('m4 3: rank grows the attack, a wounded defender is more open, a full elixir adds the Special sector', () => {
  const o0 = E.odds(duel(), 'd4', 'e6', {}).ko;
  const s1 = duel({ wins: 3 }), o1 = E.odds(s1, 'd4', 'e6', {}).ko;
  assert.ok(o1 > o0, 'rank 3 > rank 0');
  const s2 = duel(); s2.board[H.idx('e6')].hp = 1;
  assert.ok(E.odds(s2, 'd4', 'e6', {}).ko > o0);
  const s3 = H.phase(duel(), 'brawl'); s3.players.p1.elixir = 5;
  const W = E.m3.wheels(s3, 'd4', 'e6');
  assert.ok(W.att.list.some(x => x.id === 'special'));
  assert.ok(!E.m3.wheels(duel(), 'd4', 'e6').att.list.some(x => x.id === 'special'), 'no Special in the chess minute');
});

test('m4 4: every sector pair resolves by the matrix; the stops are stored and replay', () => {
  const s0 = duel(), W = E.m3.wheels(s0, 'd4', 'e6');
  W.att.list.forEach(A => W.def.list.forEach(Dd => {
    const r = E.apply(s0, { type: 'attack', from: 'd4', to: 'e6', wheel: { a: A.mid, d: Dd.mid } });
    const c = r.events.find(e => e.t === 'combat');
    const want = CM4.MATRIX[A.id][Dd.id];
    assert.strictEqual(c.m4.atk, A.id); assert.strictEqual(c.m4.dfn, Dd.id); assert.strictEqual(c.m4.res, want);
    const kind = { ko: 'ko', wound: 'wound', counter: 'backfire', miss: 'none', blocked: 'none' }[want];
    assert.strictEqual(c.kind, kind, A.id + '×' + Dd.id);
    const r2 = E.apply(s0, { type: 'attack', from: 'd4', to: 'e6', wheel: { a: c.m4.a, d: c.m4.d } });
    assert.deepStrictEqual(r2.events.find(e => e.t === 'combat').m4, c.m4, 'replay');
    assert.ok(!c.faces, 'no dice');
  }));
  const a1 = E.apply(s0, { type: 'attack', from: 'd4', to: 'e6' }).events.find(e => e.t === 'combat').m4;
  const a2 = E.apply(s0, { type: 'attack', from: 'd4', to: 'e6' }).events.find(e => e.t === 'combat').m4;
  assert.deepStrictEqual(a1, a2, 'seeded stops when the action carries none');
});

test('m4 5: outcomes() reps reproduce their rows; Special lands always and spends the elixir', () => {
  const s0 = duel();
  E.outcomes(s0, 'd4', 'e6', {}).forEach(r => {
    const st = E.apply(s0, { type: 'attack', from: 'd4', to: 'e6', faces: r.rep.slice() }).state;
    const q = st.board.find(p => p && p.id === s0.board[H.idx('e6')].id);
    assert.strictEqual(q ? q.hp : 0, r.defHp);
  });
  const s3 = H.phase(duel(), 'brawl'); s3.players.p1.elixir = 5;
  const sp = E.m3.wheels(s3, 'd4', 'e6').att.list.find(x => x.id === 'special');
  const r = E.apply(s3, { type: 'attack', from: 'd4', to: 'e6', wheel: { a: sp.mid, d: 0.1 } });
  const c = r.events.find(e => e.t === 'combat');
  assert.strictEqual(c.kind, 'ko'); assert.ok(c.super);
  assert.strictEqual(r.state.players.p1.elixir, 0);
  assert.ok(!E.m3.deceitRows || !E.m3.deceitRows(s3, 'd4', 'e6').some(x => x.available), 'no Recruit roll in V4');
});
