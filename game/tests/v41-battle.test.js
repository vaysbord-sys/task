/* v41-battle.test.js — owner round V41 (battle): the STOP dial's pure parts (N6), the "trade" moment (размен) and the i18n
   strings of the V41:battle block. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const FX = require('../js/ui-fx.js').fx;
const E = BC.engine;

test('v41 N6: the STOP dial — one lap in 0.75 s at every speed, an 11 % gold arc, wrap-around handled', () => {
  assert.equal(FX.DIAL.lap, 750);
  assert.ok(Math.abs(FX.DIAL.gold - 0.11) < 1e-9);
  assert.equal(FX.DIAL.idle, 2000, 'V52: auto-STOP (no bonus) after 2 s once the player engaged (Auto flow: 0.65 s, see v52-speed)');
  assert.equal(FX.dialPos(0), 0);
  assert.equal(FX.dialPos(375), 0.5);
  assert.equal(FX.dialPos(750), 0);
  assert.ok(Math.abs(FX.dialPos(1000) - 1 / 3) < 1e-9);
  assert.ok(FX.inGold(0.5, 0.45) && FX.inGold(0.555, 0.45) && !FX.inGold(0.57, 0.45) && !FX.inGold(0.44, 0.45));
  assert.ok(FX.inGold(0.02, 0.95), 'wraps past 1');
  assert.ok(!FX.inGold(0.07, 0.95));
  // the gold window is hit 11 % of the time by a uniform STOP
  let hit = 0; for (let i = 0; i < 10000; i++) if (FX.inGold(i / 10000, 0.3)) hit++;
  assert.ok(Math.abs(hit / 10000 - 0.11) < 0.002);
});

test('v41 N6: PERFECT only adds the declared +1 to the attacker\'s total (faces unchanged) — the shown odds stay engine-exact', () => {
  let s = E.newMatch({ tier: 'v4', seed: 9, mode: 'quick' }), at = null;
  for (let i = 0; i < 80 && !at; i++) { const acts = E.legalActions(s); at = acts.find(a => a.type === 'attack'); if (!at) s = E.apply(s, acts[(i * 7 + 9) % acts.length]).state; }
  assert.ok(at);
  const plain = E.apply(s, Object.assign({}, at)).events.find(e => e.t === 'combat');
  const perf = E.apply(s, Object.assign({}, at, { power: true })).events.find(e => e.t === 'combat');
  assert.deepEqual(perf.faces, plain.faces, 'same seed → same faces with or without PERFECT');
  assert.equal(perf.totals.att, plain.totals.att + 1);
  assert.equal(perf.totals.def, plain.totals.def);
});

test('v41 trade (размен): even totals → even · both hurt → both · backfire → back · otherwise none', () => {
  assert.equal(FX.tradeOf({ margin: 0, band: 'graze', kind: 'wound' }), 'even');
  assert.equal(FX.tradeOf({ totals: { att: 12, def: 12 }, band: 'graze' }), 'even');
  assert.equal(FX.tradeOf({ margin: -15, band: 'backfire', kind: 'backfire', dmgAtt: 1 }), 'back');
  assert.equal(FX.tradeOf({ margin: 3, band: 'hit', dmgAtt: 1, dmgDef: 2 }), 'both');
  assert.equal(FX.tradeOf({ margin: 3, band: 'hit', kind: 'wound', dmgDef: 2 }), null);
  assert.equal(FX.tradeOf({ margin: -8, band: 'miss', kind: 'none' }), null);
  assert.equal(FX.tradeOf(null), null);
});

test('v41 i18n: the STOP / trade strings exist in EN and RU, and the V4 HOLD help texts now talk about STOP', () => {
  const I = BC.i18n;
  const keys = ['fx.stop', 'fx.stopHint', 'fx.goldGhost', 'fx.trade', 'fx.tradeEven', 'fx.tradeBack', 'tut.hold4', 'howto.c8.b'];
  for (const l of ['en', 'ru']) {
    const d = I.DICT[l];
    keys.forEach(k => assert.ok(d[k], l + ' ' + k));
    assert.ok(!/HOLD|Hold|ДЕРЖИ|Держи/.test(d['tut.hold4'] + d['howto.c8.b'] + d['fx.stopHint']), l + ' no HOLD left');
  }
});
