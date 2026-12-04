/* v2-mayhem.test.js — V2 owner feedback 2026-12-04 («too many wounds and misses… it needs mayhem»):
 * 75 % lethal bands (exact enumeration), King = everyone (HP 3, no DEF, Royal Armour stays), the recovery rule,
 * named ranks, bounty XP = the victim's rank, Legend (rank 4) → Queen, quips, V1 default. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const E = BC.engine, D = BC.data, I = BC.i18n;
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
function m2(p1, p2, extra) {
  if (!p1.some(e => e.cls === 'K')) p1 = p1.concat([{ sq: 'a1', cls: 'K' }]);
  if (!p2.some(e => e.cls === 'K')) p2 = p2.concat([{ sq: 'h8', cls: 'K' }]);
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 'v4', mech: 'v2', seed: 41, clock: { ms: D.MATCH_MS }, setup: { p1, p2 } }, extra || {}));
}
const A = (from, to, o) => Object.assign({ type: 'attack', from, to }, o || {});

test('mayhem 1: exact enumeration of the 400 face pairs — equal fresh pieces: kill 73.75 · wound 9.75 · miss 11.25 · backfire 5.25 %', () => {
  const tally = { backfire: 0, miss: 0, graze: 0, crit: 0 };
  for (let a = 1; a <= 20; a++) for (let d = 1; d <= 20; d++) tally[E._.bandOf2(a - d)]++;
  assert.deepEqual(tally, { backfire: 21, miss: 45, graze: 39, crit: 295 });
  assert.equal(tally.crit / 400, 0.7375); assert.equal(tally.graze / 400, 0.0975);
  assert.equal(tally.miss / 400, 0.1125); assert.equal(tally.backfire / 400, 0.0525);
  // the engine odds agree (a kill takes every remaining heart)
  const s = m2([{ sq: 'd4', cls: 'N' }], [{ sq: 'e6', cls: 'B' }]);
  const o = E.odds(s, 'd4', 'e6');
  assert.equal(o.ko, 0.7375); assert.equal(o.wound, 0.0975); assert.equal(o.none, 0.1125); assert.equal(o.backfire, 0.0525);
  // modifiers push past 75 %: one wound on the defender (+1) → 77.25 %, rank 1 too → 80.5 %
  const w = m2([{ sq: 'd4', cls: 'N' }], [{ sq: 'e6', cls: 'B', hp: 2 }]);
  assert.equal(E.odds(w, 'd4', 'e6').ko, 0.7725);
  const w2 = m2([{ sq: 'd4', cls: 'N', xp: 1 }], [{ sq: 'e6', cls: 'B', hp: 2 }]);
  assert.equal(E.odds(w2, 'd4', 'e6').ko, 0.805);
  // V1 stays untouched
  const v1 = E.newMatch({ tier: 'v4', seed: 41, setup: { p1: [{ sq: 'd4', cls: 'P' }, { sq: 'a1', cls: 'K' }], p2: [{ sq: 'e5', cls: 'P' }, { sq: 'h8', cls: 'K' }] } });
  assert.equal(Math.round(E.odds(v1, 'd4', 'e5').p.crit * 400), 78);
});

test('mayhem 2 (owner round 2): King HP 3, no extra DEF, no Royal Armour — his first K.O. ends the match', () => {
  assert.deepEqual(D.COMBAT_V2.CLS.K, { hp: 3, atk: 0, def: 0, pow: 0 });
  assert.equal(D.COMBAT_V2.KING_ARMOUR, false);
  const s = m2([{ sq: 'd4', cls: 'Q' }], [{ sq: 'd6', cls: 'K' }]);
  assert.equal(at(s, 'd6').maxHp, 3); assert.equal(at(s, 'd6').armour, false);
  const r = E.apply(s, A('d4', 'd6', { faces: [12, 3] }));
  assert.ok(r.state.over && r.state.over.reason === 'regicide');
});

test('mayhem 3: recovery rule — the survivor may not strike back at its attacker on its side\'s next turn (may move or hit others)', () => {
  // p1 Rook d4 misses the p2 Rook d6; a p2 Knight on f5 could also hit d4; a p1 pawn on b6 is another target for d6
  let s = m2([{ sq: 'd4', cls: 'R' }, { sq: 'b6', cls: 'P' }], [{ sq: 'd6', cls: 'R' }]);
  const r = E.apply(s, A('d4', 'd6', { faces: [2, 15] }));
  s = r.state;
  assert.equal(at(s, 'd6').recov, at(s, 'd4').id);
  assert.ok(r.events.some(e => e.t === 'recover' && e.sq === 'd6'));
  const acts = E.legalActions(s, {});
  assert.ok(!acts.some(a => a.type === 'attack' && a.from === 'd6' && a.to === 'd4'), 'no strike back at the attacker');
  assert.ok(acts.some(a => a.type === 'attack' && a.from === 'd6' && a.to === 'b6'), 'another target is fine');
  assert.ok(acts.some(a => a.type === 'move' && a.from === 'd6'), 'it may move');
  assert.ok(!E.legalMoves(s, 'd6').some(m => m.to === 'd4'), 'the UI gets no highlight on the attacker');
  assert.throws(() => E.apply(s, A('d6', 'd4')));
  assert.equal(E.clone(s).board[ix(s, 'd6')].recov, at(s, 'd4').id, 'clone keeps it');
  // after p2's turn it is lifted
  s = E.apply(s, { type: 'move', from: 'h8', to: 'g8' }).state;
  assert.equal(at(s, 'd6').recov, undefined);
  s = E.apply(s, { type: 'move', from: 'b6', to: 'b7' }).state;
  assert.ok(E.legalActions(s, {}).some(a => a.type === 'attack' && a.from === 'd6' && a.to === 'd4'));
  // the AI respects it
  let t = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R' }]);
  t = E.apply(t, A('d4', 'd6', { faces: [2, 15] })).state;
  for (const lvl of ['rookie', 'veteran', 'warlord']) {
    const a = BC.ai.choose(t, lvl, null, { deterministic: true });
    assert.ok(!(a.type === 'attack' && a.from === 'd6' && a.to === 'd4'), lvl + ' ' + JSON.stringify(a));
  }
  // V1 never sets it
  const v1 = E.newMatch({ tier: 'v4', seed: 41, setup: { p1: [{ sq: 'd4', cls: 'R' }, { sq: 'a1', cls: 'K' }], p2: [{ sq: 'd6', cls: 'R' }, { sq: 'h8', cls: 'K' }] } });
  assert.equal(at(E.apply(v1, A('d4', 'd6', { faces: [2, 15] })).state, 'd6').recov, undefined);
});

test('mayhem 4: rank titles EN / RU (RU without Latin), shown on the card info', () => {
  const T = D.COMBAT_V2.rankTitle;
  assert.deepEqual([1, 2, 3, 4, 5, 9].map(r => T(r, 'en')), ['Battle-tested', 'Seasoned', 'Veteran', 'Legend', 'Immortal of History', 'Immortal of History']);
  assert.deepEqual([1, 2, 3, 4, 5].map(r => T(r, 'ru')), ['Обстрелянный', 'Бывалый', 'Ветеран', 'Легенда', 'Бессмертный']);
  assert.equal(T(0, 'en'), '');
  for (let r = 1; r <= 5; r++) {
    assert.ok(I.DICT.en['rank.t' + r] && I.DICT.ru['rank.t' + r], 'rank.t' + r);
    assert.equal(I.DICT.ru['rank.t' + r].match(/[A-Za-z]/), null);
  }
  const s = m2([{ sq: 'd4', cls: 'R', xp: 3 }], [{ sq: 'd6', cls: 'R' }]);
  assert.equal(D.pieceInfo(s, at(s, 'd4'), 'ru').v2.title, 'Бывалый');
  // a rank-up event carries the title; the UI floats it
  const r = E.apply(s, A('d4', 'd6', { faces: [15, 5] }));
  const ev = r.events.find(e => e.t === 'rank');
  assert.ok(ev && ev.rank === 3 && ev.title === 'Veteran', JSON.stringify(ev));
  const V2 = require('../js/ui-v2.js');
  assert.equal(V2.starsText(2), '⭐⭐'); assert.equal(V2.starsText(4), '⭐4'); assert.equal(V2.bloodText(1), '🩸');
  assert.deepEqual(V2.badgeKinds({ xp: 9, rank: 5, hp: 1, maxHp: 3 }).slice(0, 2), [['blood', 2], ['stars', 5]]);
  assert.match(rd('js/ui-v2.js'), /rank\.t/);
});

test('mayhem 5: bounty XP = the victim\'s rank, on top of the normal XP', () => {
  // pawn (rank 1) killed by a pawn: 1 + 1
  let s = m2([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'P', xp: 1 }]);
  let r = E.apply(s, A('d4', 'e5', { faces: [15, 5] }));
  assert.equal(at(r.state, 'e5').xp, 2);
  assert.equal(r.events.find(e => e.t === 'slayer').xp, 1);
  // a rank-0 victim: no bounty
  s = m2([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'P' }]);
  r = E.apply(s, A('d4', 'e5', { faces: [15, 5] }));
  assert.equal(at(r.state, 'e5').xp, 1); assert.ok(!r.events.some(e => e.t === 'slayer'));
  // a rank-5 Queen killed by a Queen: 1 + 5 — and the chronicle notes a Legend slain
  s = m2([{ sq: 'd4', cls: 'Q' }], [{ sq: 'd6', cls: 'Q', xp: 9 }]);
  r = E.apply(s, A('d4', 'd6', { faces: [18, 2] }));
  assert.equal(at(r.state, 'd6').xp, 6);
  assert.ok(r.state.chronicle.some(c => c.key === 'legendSlain'));
});

test('mayhem 6: a Legend (rank 4) is crowned a Queen on the spot — keeps XP, rank, name; Queens and Kings stay', () => {
  // a knight with 5 XP kills a knight (+1) → 6 XP = rank 4
  const s = m2([{ sq: 'd4', cls: 'N', xp: 5 }], [{ sq: 'e6', cls: 'N' }]);
  const n0 = E.pieceName(at(s, 'd4'));
  const r = E.apply(s, A('d4', 'e6', { faces: [15, 5] }));
  const p = at(r.state, 'e6');
  assert.equal(p.cls, 'Q'); assert.equal(p.rank, 4); assert.equal(p.xp, 6); assert.equal(p.maxHp, 3);
  assert.ok(E.pieceName(p).length > 0 && n0.length > 0);
  assert.ok(r.events.some(e => e.t === 'promote' && e.cls === 'Q'));
  const lq = r.events.find(e => e.t === 'legendQueen');
  assert.ok(lq && lq.from === 'N' && lq.rank === 4);
  assert.ok(r.state.chronicle.some(c => c.key === 'legendQueen'));
  // a King reaching rank 4 stays a King
  const k = m2([{ sq: 'd4', cls: 'K', xp: 5 }], [{ sq: 'e5', cls: 'N' }]);
  const rk = E.apply(k, A('d4', 'e5', { faces: [15, 5] }));
  assert.equal(at(rk.state, 'e5').cls, 'K');
  assert.ok(!rk.events.some(e => e.t === 'legendQueen'));
});

test('mayhem 7: generals\' quips for rank-up, Legend → Queen, a Legend slain, a recovering piece (EN + RU, no Latin)', () => {
  const G = BC.generals || BC.dataGenerals || null;
  const src = rd('js/data-generals.js');
  ['rankUp', 'legendQueen', 'legendSlain', 'recover'].forEach(k => assert.match(src, new RegExp(k + '\\s*:'), k));
  ['v2.tag.recover', 'v2.ev.queen', 'v2.ev.recover'].forEach(k => {
    assert.ok(I.DICT.en[k] && I.DICT.ru[k], k);
    assert.equal(String(I.DICT.ru[k]).replace(/\{\w+\}/g, '').match(/[A-Za-z]{2,}/), null, k);
  });
  void G;
});

test('mayhem 8: V3 "Brawl" is the default mechanics (owner round 3); the play sheet stacks full-width buttons on phones', () => {
  const UA = require('../js/ui-app.js');
  assert.equal(UA.app.SETTINGS0.mech, 'v3');
  assert.equal(UA.app.normMech('nope'), 'v3');
  const css = rd('css/style.css');
  assert.match(css, /\.chooser-layer \.chooser \.ch-in\{[^}]*flex-direction:column;[^}]*align-items:stretch/);
  assert.match(css, /\.chooser-layer \.chooser \.ch-in > \.btn\{[^}]*width:100%/);
  assert.match(rd('js/ui-screens.js'), /cls: 'chooser-layer'/);
});
