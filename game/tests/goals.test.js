/* goals.test.js — V3 §2.8: objective missions on skirmish8 (pure engine). Each goal kind wins and loses in a tiny
 * scripted position; personas and mission ids land on the pieces; the runner AI heads for rank 1; goalState is pure. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data, A = BC.ai;

const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
function mission(goal, p1, p2, extra) {
  return E.newMatch(Object.assign({ board: 'skirmish8', tier: 'v3', mode: 'skirmish', seed: 5, armies: { p1: 'tokugawa', p2: 'maurya' },
    skirmish: { goal, rout: false, levels: false }, setup: { p1, p2 } }, extra || {}));
}
const mv = (s, from, to) => E.apply(s, { type: 'move', from, to }).state;
const kill = (s, from, to) => E.apply(s, { type: 'attack', from, to, face: 20 }).state;
const over = s => s.over && [s.over.winner, s.over.reason];

test('setup fields land on the piece: id, persona (roster string or object), art, runner, hpBonus, leader, mirror', () => {
  const s = mission({ kind: 'capture', who: 'u1', rounds: 9 },
    [{ sq: 'e1', cls: 'K', id: 'tokugawa.K', persona: 'tokugawa.K' }, { sq: 'd2', cls: 'P', id: 'u7', name: { en: 'Iga guides', ru: 'Проводники из Иги' }, art: 'jp-ashigaru' }],
    [{ sq: 'e8', cls: 'R', id: 'u1', persona: { id: 'west.x', name: { en: 'Oda Hidenobu', ru: 'Ода Хидэнобу' }, note: { en: 'n', ru: 'н' } }, hpBonus: 1, leader: true, runner: true, mirror: true }]);
  const k = at(s, 'e1'), u = at(s, 'd2'), e = at(s, 'e8');
  assert.equal(k.id, 'tokugawa.K'); assert.equal(k.rid, 'tokugawa.K'); assert.equal(k.persona.name.en, 'Tokugawa Ieyasu');
  assert.equal(u.art, 'jp-ashigaru'); assert.equal(E.pieceInfo(s, 'd2', 'ru').name, 'Проводники из Иги');
  assert.equal(E.pieceInfo(s, 'd2', 'en').art, 'cut/jp-ashigaru.webp');
  assert.equal(e.rid, 'west.x'); assert.equal(e.maxHp, 4); assert.equal(e.leader, true); assert.equal(e.runner, true); assert.equal(e.mirror, true);
  assert.equal(E.pieceInfo(s, 'e8', 'en').name, 'Oda Hidenobu');
  const c = E.clone(s);
  assert.equal(c.board[ix(c, 'e8')].runner, true); assert.equal(c.board[ix(c, 'd2')].art, 'jp-ashigaru');
  assert.deepEqual(E.goalState(s), { kind: 'capture', rounds: 9, round: 1, roundsLeft: 9, done: false, failed: false, reason: null, who: 'u1', sq: [], protect: [], altWin: null });
  assert.equal(s.players.p1.elixir, 3, 'missions run tier v3: elixir on');
  assert.equal(s.cfg.clock, null, 'no clock in missions');
});

test('reach: after p1\'s action the walker on a flag wins; the walker K.O.\'d loses', () => {
  const g = { kind: 'reach', who: 'tokugawa.K', sq: ['e3'], rounds: 6 };
  let s = mission(g, [{ sq: 'e1', cls: 'K', id: 'tokugawa.K' }], [{ sq: 'a8', cls: 'P', id: 'x' }, { sq: 'h8', cls: 'R', id: 'r' }]);
  s = mv(s, 'e1', 'e2'); s = mv(s, 'a8', 'a7');
  assert.equal(s.over, null);
  s = mv(s, 'e2', 'e3');
  assert.deepEqual(over(s), ['p1', 'goal']);
  assert.equal(E.goalState(s).done, true);
  // p2 standing a piece on the flag does nothing; the walker K.O.'d → lost
  let t = mission(g, [{ sq: 'e1', cls: 'K', id: 'tokugawa.K', hp: 1, armour: false }, { sq: 'a1', cls: 'P', id: 'p' }], [{ sq: 'e2', cls: 'R', id: 'r' }]);
  t = mv(t, 'a1', 'a2');
  t = kill(t, 'e2', 'e1');
  assert.deepEqual(over(t), ['p2', 'lost']);
});

test('mercy: like reach (stars count K.O.s elsewhere)', () => {
  let s = mission({ kind: 'mercy', who: 'maurya.K', sq: ['d2'], rounds: 4 }, [{ sq: 'd1', cls: 'K', id: 'maurya.K' }], [{ sq: 'h8', cls: 'P', id: 'x' }],
    { armies: { p1: 'maurya', p2: 'tokugawa' } });
  s = mv(s, 'd1', 'd2');
  assert.deepEqual(over(s), ['p1', 'goal']);
});

test('survive: round > rounds with every protected id alive wins; a protected id K.O.\'d loses at once', () => {
  const g = { kind: 'survive', protect: ['tokugawa.R1'], rounds: 2 };
  let s = mission(g, [{ sq: 'a1', cls: 'R', id: 'tokugawa.R1' }, { sq: 'h1', cls: 'P', id: 'p' }], [{ sq: 'h8', cls: 'P', id: 'x' }, { sq: 'g8', cls: 'P', id: 'y' }]);
  s = mv(s, 'h1', 'h2'); s = mv(s, 'h8', 'h7');
  assert.equal(s.over, null); assert.equal(E.goalState(s).roundsLeft, 1);
  s = mv(s, 'h2', 'h3'); s = mv(s, 'g8', 'g7');
  assert.deepEqual(over(s), ['p1', 'goal']);
  let t = mission(g, [{ sq: 'a1', cls: 'R', id: 'tokugawa.R1', hp: 1 }, { sq: 'h1', cls: 'P', id: 'p' }], [{ sq: 'b2', cls: 'P', id: 'x' }]);
  t = mv(t, 'h1', 'h2'); t = kill(t, 'b2', 'a1');
  assert.deepEqual(over(t), ['p2', 'lost']); assert.equal(t.over.fallen, 'tokugawa.R1');
});

test('capture: the target K.O.\'d wins; running out of rounds loses (time)', () => {
  const g = { kind: 'capture', who: 'west.hidenobu', rounds: 1 };
  let s = mission(g, [{ sq: 'd4', cls: 'Q', id: 'q' }], [{ sq: 'd6', cls: 'P', id: 'west.hidenobu' }, { sq: 'h8', cls: 'P', id: 'x' }]);
  assert.deepEqual(over(kill(s, 'd4', 'd6')), ['p1', 'goal']);
  s = mv(s, 'd4', 'c4'); s = mv(s, 'h8', 'h7');
  assert.deepEqual(over(s), ['p2', 'time']);
});

test('king: the enemy King K.O.\'d wins; your roster King K.O.\'d loses', () => {
  const g = { kind: 'king', who: 'west.ishida', rounds: 9 };
  const s = mission(g, [{ sq: 'e1', cls: 'K', id: 'tokugawa.K' }, { sq: 'd4', cls: 'Q', id: 'q' }], [{ sq: 'd5', cls: 'K', id: 'west.ishida', hp: 1, armour: false }]);
  assert.deepEqual(over(kill(s, 'd4', 'd5')), ['p1', 'goal']);
  let t = mission(g, [{ sq: 'e1', cls: 'K', id: 'tokugawa.K', hp: 1, armour: false }, { sq: 'a2', cls: 'P', id: 'p' }], [{ sq: 'e8', cls: 'K', id: 'west.ishida' }, { sq: 'e2', cls: 'R', id: 'r' }]);
  t = mv(t, 'a2', 'a3'); t = kill(t, 'e2', 'e1');
  assert.deepEqual(over(t), ['p2', 'lost']);
});

test('stop: the runner K.O.\'d wins; the runner on p1\'s back rank after p2\'s action escapes; the runner AI advances', () => {
  const g = { kind: 'stop', who: 'west.yoshihiro', rounds: 9 };
  const s = mission(g, [{ sq: 'd4', cls: 'Q', id: 'q' }, { sq: 'a1', cls: 'P', id: 'p' }], [{ sq: 'd5', cls: 'N', id: 'west.yoshihiro', runner: true }]);
  assert.deepEqual(over(kill(s, 'd4', 'd5')), ['p1', 'goal']);
  let t = mission(g, [{ sq: 'h4', cls: 'P', id: 'p', moved: true }], [{ sq: 'c3', cls: 'N', id: 'west.yoshihiro', runner: true }]);
  t = mv(t, 'h4', 'h5');
  const a = A.choose(t, 'veteran', null, {});
  assert.equal(a.from, 'c3'); assert.equal(a.to[1], '1', 'the runner heads straight for rank 1: ' + a.to);
  t = E.apply(t, a).state;
  assert.deepEqual(over(t), ['p2', 'escaped']);
  // a runner that cannot advance attacks instead
  const u = mission(g, [{ sq: 'd3', cls: 'P', id: 'p', moved: true }, { sq: 'c1', cls: 'P', id: 'p2' }, { sq: 'e1', cls: 'P', id: 'p3' }, { sq: 'h3', cls: 'P', id: 'z', moved: true }],
    [{ sq: 'd2', cls: 'K', id: 'west.yoshihiro', runner: true, armour: false }]);
  const uu = mv(u, 'h3', 'h4');
  const b = A.choose(uu, 'veteran', null, {});
  assert.equal(b.from, 'd2');
  assert.equal(b.to[1], '1', 'it still prefers to step onto rank 1 when it can');
});

test('hold: round > rounds wins; any p2 piece on a gate square after p2\'s action loses (gate)', () => {
  const g = { kind: 'hold', sq: ['d1', 'e1'], rounds: 1 };
  let s = mission(g, [{ sq: 'a1', cls: 'R', id: 'r' }], [{ sq: 'd3', cls: 'R', id: 'x' }, { sq: 'h8', cls: 'P', id: 'y' }]);
  let t = mv(s, 'a1', 'a2');
  t = mv(t, 'd3', 'd1');
  assert.deepEqual(over(t), ['p2', 'gate']);
  s = mv(s, 'a1', 'a2'); s = mv(s, 'h8', 'h7');
  assert.deepEqual(over(s), ['p1', 'goal']);
});

test('altWin: K.O. the named enemy wins at once (survive mission 1-6 style)', () => {
  const g = { kind: 'survive', protect: ['tokugawa.P8'], rounds: 8, altWin: { ko: 'west.otani' } };
  const s = mission(g, [{ sq: 'h4', cls: 'P', id: 'tokugawa.P8' }, { sq: 'd4', cls: 'Q', id: 'q' }], [{ sq: 'd6', cls: 'R', id: 'west.otani', hp: 1 }]);
  const r = kill(s, 'd4', 'd6');
  assert.deepEqual(over(r), ['p1', 'goal']); assert.equal(r.over.alt, true);
});

test('missions ignore rout and the old leader rule; the round cap reads goal.rounds', () => {
  const g = { kind: 'survive', protect: [], rounds: 3 };
  const s = mission(g, [{ sq: 'd4', cls: 'Q', id: 'q' }], [{ sq: 'd6', cls: 'P', id: 'a', leader: true }, { sq: 'h8', cls: 'P', id: 'b' }]);
  const r = kill(s, 'd4', 'd6');
  assert.equal(r.over, null, 'a K.O.\'d leader does not end a goal mission');
  assert.equal(E.goalState(r).rounds, 3);
  assert.equal(E.goalState(E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 1 })), null, 'no goal outside missions');
});
