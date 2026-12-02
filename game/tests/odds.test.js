'use strict';
// BUILD_SPEC §12.1 tests 1–7 (GDD §3.6, §8.1 C1–C3)
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine;

function mk(p1, p2, cfg) {
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 2, seed: 11, setup: { p1, p2 } }, cfg || {}));
}
function shift(s, targetSq, v, owner) {     // test fixture: an extra MOD source against the piece on targetSq
  const t = E.clone(s);
  const p = t.board[BC.util.sqToIdx(targetSq, t.size)];
  t.effects.push({ id: 'fx-test', kind: 'modVsPiece', owner, expires: 'ownerNextTurn', data: { pieceId: p.id, v } });
  return t;
}
const STRIP = {   // GDD §3.6 band strip, MOD −5…+5, in %
  riposte: [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
  repelled: [40, 35, 30, 25, 20, 15, 10, 5, 0, 0, 0],
  clash: [10, 10, 10, 10, 10, 10, 10, 10, 10, 5, 0],
  hit: [40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90],
  cut: [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]
};
const CLS = ['P', 'N', 'B', 'R', 'Q', 'K'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

test('1. every class pair × MOD −8…+8: hit chance, strip faces, multiples of 5', () => {
  for (const a of CLS) for (const d of CLS) {
    const s0 = mk([{ sq: 'd4', cls: a }], [{ sq: 'd5', cls: d }]);
    const base = E.odds(s0, 'd4', 'd5').rawMod;
    for (let m = -8; m <= 8; m++) {
      const s = m === base ? s0 : shift(s0, 'd5', m - base, 'p2');
      const o = E.odds(s, 'd4', 'd5');
      assert.equal(o.rawMod, m);
      const mc = clamp(m, -5, 5);
      assert.equal(o.mod, mc);
      assert.equal(o.capped, m !== mc);
      assert.equal(o.hit, clamp(70 + 5 * mc, 45, 95) / 100, `${a}→${d} MOD ${m}`);
      for (const band of Object.keys(STRIP)) {
        assert.equal(o.faces[band].length * 5, STRIP[band][mc + 5], `${a}→${d} MOD ${m} band ${band}`);
        assert.equal(Math.round(o.p[band] * 100), STRIP[band][mc + 5]);
      }
      for (const v of [o.p.riposte, o.p.repelled, o.p.clash, o.p.hit, o.p.cut, o.hit, o.kill, o.bleed]) {
        assert.ok(Math.abs(v * 20 - Math.round(v * 20)) < 1e-9, 'multiple of 5%');
      }
      assert.equal(o.need, clamp(7 - mc, 2, 20));
      assert.deepEqual(o.faces.riposte, [1]);
      assert.deepEqual(o.faces.cut, [20]);
    }
  }
});

test('2. Pawn → Pawn at MOD 0', () => {
  const o = E.odds(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'P' }]), 'd4', 'e5');
  assert.deepEqual(o.p, { riposte: 0.05, repelled: 0.15, clash: 0.10, hit: 0.65, cut: 0.05, miss: 0.2 });   // V3 adds p.miss (riposte + repelled)
  assert.equal(o.kill, 0.80);
  assert.equal(o.bleed, 0.15);
  assert.equal(o.need, 7);
  assert.deepEqual(o.headline, { kind: 'kill', value: 80 });
});

test('3. Pawn → fresh King; Queen → cracked King at 2♥; Knight → Rook', () => {
  let o = E.odds(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'K' }]), 'd4', 'e5');
  assert.equal(o.hit, 0.60);
  assert.equal(o.kill, 0);
  assert.deepEqual(o.headline, { kind: 'hit', value: 60 });
  o = E.odds(mk([{ sq: 'd4', cls: 'Q' }], [{ sq: 'd5', cls: 'K', hp: 2, armour: false }]), 'd4', 'd5');
  assert.equal(o.kill, 0.70);
  o = E.odds(mk([{ sq: 'd4', cls: 'N' }], [{ sq: 'e6', cls: 'R' }]), 'd4', 'e6');
  assert.equal(o.kill, 0.05);
});

test('4. Ichigeki and Gajasena at Tier 3; plain knights at Tier 2', () => {
  const p1 = [{ sq: 'd4', cls: 'N' }], p2 = [{ sq: 'e6', cls: 'N' }];
  let s = mk(p1, p2, { tier: 3 });
  assert.equal(s.board[BC.util.sqToIdx('e6', 8)].maxHp, 3);
  let o = E.odds(s, 'd4', 'e6');
  assert.equal(o.p.cut, 0.10);
  assert.equal(o.kill, 0.10);
  s = mk(p1, p2, { tier: 2 });
  assert.equal(s.board[BC.util.sqToIdx('e6', 8)].maxHp, 2);
  o = E.odds(s, 'd4', 'e6');
  assert.equal(o.kill, 0.75);
});

test('5. Support ±2 (Tier 2+), 0 at Tier 1', () => {
  const att = { sq: 'd4', cls: 'R' };
  let s = mk([att, { sq: 'c6', cls: 'P' }, { sq: 'e6', cls: 'P' }, { sq: 'c5', cls: 'P' }], [{ sq: 'd5', cls: 'P' }]);
  assert.equal(E.support(s, 'd4', 'd5'), 2);
  s = mk([att], [{ sq: 'd5', cls: 'P' }, { sq: 'c6', cls: 'P' }, { sq: 'd6', cls: 'P' }, { sq: 'e6', cls: 'P' }, { sq: 'e5', cls: 'P' }]);
  assert.equal(E.support(s, 'd4', 'd5'), -2);
  s = mk([att, { sq: 'c6', cls: 'P' }, { sq: 'e6', cls: 'P' }, { sq: 'c5', cls: 'P' }], [{ sq: 'd5', cls: 'P' }], { tier: 1 });
  assert.equal(E.support(s, 'd4', 'd5'), 0);
  assert.ok(!E.odds(s, 'd4', 'd5').breakdown.some(x => x.label === 'Support'));
});

test('6. MOD clamp: Legend Queen + Support 2 + Fate = +5 capped', () => {
  const s = mk([{ sq: 'd4', cls: 'Q', stars: 3 }, { sq: 'c6', cls: 'P' }, { sq: 'e6', cls: 'P' }], [{ sq: 'd5', cls: 'P' }]);
  const o = E.odds(s, 'd4', 'd5', { fate: true });
  assert.equal(o.rawMod, 2 + 3 + 2 + 3);
  assert.equal(o.mod, 5);
  assert.equal(o.capped, true);
  assert.equal(o.hit, 0.95);
});

test('7. Volley: bishop 3 squares away, face 1 → Repelled, no Fate', () => {
  const s = mk([{ sq: 'a1', cls: 'B' }, { sq: 'h1', cls: 'K' }], [{ sq: 'd4', cls: 'P' }, { sq: 'h8', cls: 'K' }]);
  const o = E.odds(s, 'a1', 'd4');
  assert.equal(o.ranged, true);
  assert.equal(o.p.riposte, 0);
  assert.equal(o.p.clash, 0);
  assert.equal(o.kill, 0.75);     // GDD §3.6: a ranged Bishop kills a pawn 75%
  assert.equal(o.bleed, 0);
  const r = E.resolveAttack(s, { type: 'attack', from: 'a1', to: 'd4' }, 1);
  const c = r.events.find(e => e.t === 'combat');
  assert.equal(c.band, 'repelled');
  assert.equal(r.state.players.p1.fate, 0);
  assert.equal(r.state.board[0].hp, 2);
});

test('headline (GDD §6.3 v1.1): a kill that only Heaven\'s Cut can deliver headlines ♥hit, not ☠5', () => {
  // Knight → Rook: only a natural 20 kills, so the pill must read the hit chance
  const o = E.odds(mk([{ sq: 'd4', cls: 'N' }], [{ sq: 'e6', cls: 'R' }]), 'd4', 'e6');
  assert.equal(o.kill, 0.05);
  assert.deepEqual(o.headline, { kind: 'hit', value: Math.round(o.hit * 100) });
  // Pawn → 2♥ Knight: Clash + Hit wound, Cut alone kills → ♥
  const o2 = E.odds(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'N' }]), 'd4', 'e5');
  assert.ok(o2.kill > 0 && o2.headline.kind === 'hit', JSON.stringify(o2.headline));
});
