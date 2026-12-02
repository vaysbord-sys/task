/* v4-match.test.js — docs/V4-combat.md §5.1: a whole v4 match (HP, rulesV, elixir, the clock end + King's Duel),
 * lessons and missions on tier v4, and the legacy guard (tier v3 keeps the V3 odds shape). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data, C = BC.campaign, RNG = BC.rng;

const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];

test('V4M 1: newMatch tier v4 — HP P2 N3 B3 R3 Q3 K4 for every army, rulesV 4, elixir p1 3 on turn 1 / p2 1 on its turn 1', () => {
  for (const armies of [{ p1: 'tokugawa', p2: 'maurya' }, { p1: 'china', p2: 'tokugawa' }]) {
    const s = E.newMatch({ board: 'sekigahara8', tier: 'v4', seed: 9, clock: { ms: D.MATCH_MS }, armies });
    assert.equal(s.rulesV, 4); assert.equal(E.clone(s).rulesV, 4);
    const want = { P: 2, N: 3, B: 3, R: 3, Q: 3, K: 4 };
    s.board.filter(Boolean).forEach(p => { assert.equal(p.hp, want[p.cls], p.id); assert.equal(p.maxHp, want[p.cls], p.id); });
    assert.equal(at(s, 'e1').armour, true);
    assert.equal(s.players.p1.elixir, 3); assert.equal(s.players.p2.elixir, 0);
    const r = E.apply(s, { type: 'move', from: 'e2', to: 'e4' });
    assert.equal(r.state.players.p2.elixir, 1);
    // pieceInfo shows the V4 numbers and the one special effect
    const info = E.pieceInfo(s, 'd1', 'en');
    assert.deepEqual(info.combat4, { hp: 3, atk: 3, def: 3, pow: 1 });
    assert.equal(info.special.effect, '+3 to your die · +1 ❤ · no backfire');
  }
  // hpBonus (missions) +1 max ❤ on top of the v4 class HP
  const m = E.newMatch({ board: 'sekigahara8', tier: 'v4', seed: 1, setup: { p1: [{ sq: 'a1', cls: 'K' }, { sq: 'b1', cls: 'N', hpBonus: 1 }], p2: [{ sq: 'h8', cls: 'K', hpBonus: 1 }] } });
  assert.equal(at(m, 'b1').maxHp, 4); assert.equal(at(m, 'h8').maxHp, 5);
  assert.equal(E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 1 }).rulesV, undefined, 'legacy tiers have no rulesV');
});

test('V4M 2: timeUp — the Duel bonus reads the v4 King ❤ (0–4) + ★; duelOdds = brute force; totals = material + 5', () => {
  let s = E.newMatch({ board: 'sekigahara8', tier: 'v4', seed: 21, clock: { ms: D.MATCH_MS },
    setup: { p1: [{ sq: 'e1', cls: 'K', stars: 1 }, { sq: 'd4', cls: 'Q' }], p2: [{ sq: 'e8', cls: 'K', hp: 2 }, { sq: 'd5', cls: 'P' }] } });
  s = E.apply(s, { type: 'attack', from: 'd4', to: 'd5', faces: [20, 1] }).state;       // p1 takes the pawn: 1 pt
  const od = E.duelOdds(s);
  assert.deepEqual(od.bonus, { p1: 4 + 1, p2: 2 });
  let w1 = 0, w2 = 0;
  for (let a = 1; a <= 20; a++) for (let b = 1; b <= 20; b++) { if (a + 5 > b + 2) w1++; else if (a + 5 < b + 2) w2++; }
  assert.ok(Math.abs(od.p1 - w1 / (w1 + w2)) < 1e-12); assert.ok(Math.abs(od.p1 + od.p2 - 1) < 1e-12);
  // contract table: P(p1) for a bonus difference 0…4 = 50.0 / 55.1 / 59.9 / 64.5 / 68.8 %
  const pd = k => { let x = 0, y = 0; for (let a = 1; a <= 20; a++) for (let b = 1; b <= 20; b++) { if (a + k > b) x++; else if (a + k < b) y++; } return x / (x + y); };
  assert.deepEqual([0, 1, 2, 3, 4].map(k => (100 * pd(k)).toFixed(1)), ['50.0', '55.1', '59.9', '64.5', '68.8']);
  const r = E.apply(s, { type: 'timeUp', duel: [2, 15] });     // p1 2+5 = 7 vs p2 15+2 = 17 → p2 wins the Duel
  const o = r.state.over;
  assert.equal(o.reason, 'time'); assert.equal(o.duel.winner, 'p2');
  assert.deepEqual(o.score.p1, { material: 1, duel: 0, total: 1 }); assert.deepEqual(o.score.p2, { material: 0, duel: 5, total: 5 });
  assert.equal(o.winner, 'p2');
  // without scripted faces the Duel is seeded: two replays agree
  const a = E.apply(s, { type: 'timeUp' }).state.over, b = E.apply(s, { type: 'timeUp' }).state.over;
  assert.deepEqual(a.duel.rolls, b.duel.rolls);
});

test('V4M 3: lessons are tier v4 and lesson 2/4 coach keys exist in EN and RU; campaign buildCfg is tier v4', () => {
  D.LESSONS.forEach(L => {
    assert.equal(L.tier, 'v4');
    const s = E.newMatch(D.lessonCfg(L.id, 'tokugawa', 'maurya'));
    assert.equal(s.rulesV, 4); assert.equal(s.cfg.tier, 'v4');
  });
  const fight = D.LESSONS.find(L => L.id === 'fight');
  assert.deepEqual(fight.coach.map(c => c.on + '>' + c.line),
    ['start>tut.tapEnemy', 'cine>tut.pct4', 'cine>tut.dice', 'ko>tut.ko', 'crit>tut.ko', 'wound>tut.wound', 'miss>tut.miss', 'backfire>tut.backfire', 'resolved>tut.hold4']);
  assert.ok(D.LESSONS.find(L => L.id === 'win').coach.some(c => c.on === 'armour' && c.line === 'tut.armour4'));
  const keys = ['tut.pct4', 'tut.dice', 'tut.ko', 'tut.wound', 'tut.miss', 'tut.backfire', 'tut.hold4', 'tut.armour4', 'sp.fx.v4', 'rule.oneLine',
    'band.backfire', 'band.miss', 'band.graze', 'band.hit', 'band.heavy', 'band.crit', 'kind.ko', 'kind.wound', 'kind.none', 'kind.backfire',
    'howto.r2', 'howto.c2.t', 'howto.c2.b', 'howto.c3.b', 'howto.c6.b', 'howto.c7.b', 'howto.lgMiss', 'howto.lgClash', 'howto.lgHit', 'howto.lgCrit'];
  const Dct = BC.i18n.DICT;
  keys.forEach(k => {
    assert.ok(Dct.en[k] && Dct.ru[k], k + ' EN+RU');
    const latin = String(Dct.ru[k]).replace(/\{\w+\}/g, '').match(/[A-Za-z]{2,}/g) || [];
    assert.deepEqual(latin, [], k + ' RU has no Latin words');
  });
  assert.equal(Dct.en['tut.pct4'].indexOf('{p}') >= 0 && Dct.ru['tut.pct4'].indexOf('{p}') >= 0, true);
  BC.campData.MISSIONS.forEach(m => {
    const cfg = C.buildCfg(m.id, null, { seed: 3 });
    assert.equal(cfg.tier, 'v4', m.id);
    const s = E.newMatch(cfg);
    assert.equal(s.rulesV, 4);
    s.board.filter(Boolean).forEach(p => assert.equal(p.maxHp, D.COMBAT4.CLS[p.cls].hp + (p.hpBonus || 0), m.id + ' ' + p.id));
  });
});

/** a tiny mission through the real buildCfg (Appendix B shape) */
function tiny(over) {
  return Object.assign({ id: 't4-' + over.kind, ch: 1, ai: 'rookie', rounds: 3, icon: 'flag', enemy: 'west', place: 'seki',
    goal: { en: 'x', ru: 'х' }, brief: { en: 'x', ru: 'х' }, hint: { en: 'x', ru: 'х' }, stars: [['win'], ['win'], ['win']], reward: { cards: [] } }, over);
}
const game = m => E.newMatch(C.buildCfg(m, null, { seed: 7 }));
const run = (s, list) => { list.forEach(a => { if (!s.over) s = E.apply(s, a).state; }); return s; };
const mv = (from, to) => ({ type: 'move', from, to });
const hit = (from, to, f) => ({ type: 'attack', from, to, faces: f || [20, 1] });

test('V4M 4: one mission of each goal kind wins and loses under v4 (scripted faces)', () => {
  // reach / mercy: the walker on the flag wins; the walker falling loses
  for (const kind of ['reach', 'mercy']) {
    const m = tiny({ kind, target: { who: 'tokugawa.K', sq: ['e3'] }, p1: [['tokugawa.K', 'e2']], p2: [['@raider', 'P', 'a7']] });
    assert.equal(run(game(m), [mv('e2', 'e3')]).over.winner, 'p1');
    const m2 = tiny({ kind, target: { who: 'tokugawa.P1', sq: ['a8'] }, p1: [['tokugawa.P1', 'd4'], ['tokugawa.K', 'h1']], p2: [['@raider', 'P', 'e5']] });
    const s = run(game(m2), [mv('h1', 'g1'), hit('e5', 'd4')]);
    assert.equal(s.over.winner, 'p2'); assert.equal(s.over.reason, 'lost');
  }
  // survive: past the limit wins; the protected id K.O.'d loses (a v4 pawn has 2 ❤: one crit)
  const sv = tiny({ kind: 'survive', rounds: 2, protect: ['tokugawa.P1'], p1: [['tokugawa.P1', 'd4'], ['@eastSpear', 'P', 'h2']], p2: [['@westSpear', 'P', 'a7'], ['@westSpear', 'P', 'e5']] });
  assert.equal(run(game(sv), [mv('h2', 'h3'), mv('a7', 'a6'), mv('h3', 'h4'), mv('a6', 'a5')]).over.winner, 'p1');
  assert.equal(run(game(sv), [mv('h2', 'h3'), hit('e5', 'd4')]).over.reason, 'lost');
  // a graze only wounds the protected pawn (2 ❤ → 1): the mission goes on
  const g = run(game(sv), [mv('h2', 'h3'), hit('e5', 'd4', [10, 10])]);
  assert.equal(g.over, null); assert.equal(at(g, 'd4').hp, 1);
  // capture: the target K.O.'d wins; time loses
  const cp = tiny({ kind: 'capture', target: { who: 'west.konishi' }, p1: [['tokugawa.N1', 'c3'], ['tokugawa.K', 'h1']], p2: [['west.konishi', 'd5'], ['west.ukita', 'a8']] });
  assert.equal(run(game(cp), [hit('c3', 'd5')]).over.winner, 'p1');
  const ct = run(game(cp), [mv('h1', 'g1'), mv('a8', 'a7'), mv('g1', 'h1'), mv('a7', 'a8'), mv('h1', 'g1'), mv('a8', 'a7')]);
  assert.equal(ct.over.winner, 'p2'); assert.equal(ct.over.reason, 'time');
  // king: the armoured King needs two landing blows (the first crit leaves him on 1 ❤), then falls
  const kg = tiny({ kind: 'king', rounds: 6, target: { who: 'west.ishida' }, p1: [['tokugawa.Q', 'd4'], ['tokugawa.K', 'a1']], p2: [['west.ishida', 'e5'], ['west.ukita', 'h8']] });
  let s = run(game(kg), [hit('d4', 'e5')]);
  assert.equal(s.over, null); assert.equal(at(s, 'e5').hp, 1); assert.equal(at(s, 'e5').armour, false);
  s = run(s, [mv('h8', 'h7'), hit('d4', 'e5')]);
  assert.equal(s.over.winner, 'p1'); assert.equal(s.over.reason, 'goal');
  // king (lose): your roster King K.O.'d loses
  const kl = tiny({ kind: 'king', target: { who: 'west.ishida' }, p1: [['tokugawa.P1', 'a2'], ['tokugawa.K', 'd4']], p2: [['west.ishida', 'h8'], ['west.ukita', 'e5']] });
  s = run(game(kl), [mv('a2', 'a3'), hit('e5', 'd4'), mv('a3', 'a4'), hit('e5', 'd4')]);
  assert.equal(s.over.winner, 'p2'); assert.equal(s.over.reason, 'lost');
  // hold: the limit passed with the gate clear wins; an enemy on the gate loses
  const hd = tiny({ kind: 'hold', rounds: 1, icon: 'gate', squares: ['d1'], p1: [['@numataGuard', 'P', 'h2']], p2: [['@sanadaSpear', 'P', 'd3']] });
  assert.equal(run(game(hd), [mv('h2', 'h3'), mv('d3', 'd2')]).over.winner, 'p1');
  const hd2 = Object.assign({}, hd, { rounds: 3 });
  assert.equal(run(game(hd2), [mv('h2', 'h3'), mv('d3', 'd2'), mv('h3', 'h4'), mv('d2', 'd1')]).over.winner, 'p2');
  // stop: knocking out the runner wins
  const st = tiny({ kind: 'stop', rounds: 6, target: { who: 'west.yoshihiro', escape: 'rank1' }, p1: [['tokugawa.R1', 'd4'], ['tokugawa.K', 'h1']], p2: [['west.yoshihiro', 'd5', { runner: true }], ['west.ukita', 'a8']] });
  assert.equal(run(game(st), [hit('d4', 'd5')]).over.winner, 'p1');
});

test('V4M 5: legacy guard — tier v3 odds() keeps the V3 shape (riposte…cut, the 5·(14 + m) rule); v3 HP unchanged', () => {
  const s = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 5, clock: { ms: D.MATCH_MS } });
  assert.equal(at(s, 'e1').hp, D.CLASSES.K.hp); assert.equal(at(s, 'd1').hp, D.CLASSES.Q.hp);
  const t = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 5, setup: { p1: [{ sq: 'd4', cls: 'N' }, { sq: 'a1', cls: 'K' }], p2: [{ sq: 'e6', cls: 'B' }, { sq: 'h8', cls: 'K' }] } });
  const o = E.odds(t, 'd4', 'e6');
  ['riposte', 'repelled', 'clash', 'hit', 'cut'].forEach(k => assert.ok(k in o.p, k));
  assert.ok(Math.abs(o.hit - Math.min(0.95, Math.max(0.45, 0.05 * (14 + o.mod)))) < 1e-12);
  assert.ok(o.faces && o.need != null && o.kinds === undefined && o.bandGrid === undefined);
  // the v3 resolver still reads action.face (one die) and keeps its band names
  const r = E.apply(t, { type: 'attack', from: 'd4', to: 'e6', face: 20 });
  const cb = r.events.find(e => e.t === 'combat');
  assert.equal(cb.band, 'cut'); assert.deepEqual(cb.faces, [20]); assert.equal(cb.v, undefined);
});
