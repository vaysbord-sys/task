'use strict';
// BUILD_SPEC §12.1 tests 15–20 (GDD §3.2, §3.8, §3.9, §8.1 C6, C9)
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data;

function mk(p1, p2, cfg) {
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 2, seed: 5, setup: { p1, p2 } }, cfg || {}));
}
const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
const rank = (s, r) => { let o = ''; for (let c = 0; c < s.size; c++) { const p = s.board[(r - 1) * s.size + c]; o += p ? p.cls : '.'; } return o; };
function faceFor(s, from, to, band, opts) { return E.odds(s, from, to, opts || {}).faces[band][0]; }

test('15. newMatch: counts, 8×8 back ranks, forts, Spirit 1/2 → 2/3 after the first Dawns, hands of 4', () => {
  const s8 = E.newMatch({ board: 'sekigahara8', tier: 2, seed: 9 });
  assert.equal(s8.board.filter(Boolean).length, 32);
  assert.equal(rank(s8, 1), 'RNBQKBNR'); assert.equal(rank(s8, 8), 'RNBQKBNR');
  assert.equal(rank(s8, 2), 'PPPPPPPP'); assert.equal(rank(s8, 7), 'PPPPPPPP');
  assert.equal(at(s8, 'e1').char, 'ieyasu'); assert.equal(at(s8, 'b1').char, 'iiNaomasa'); assert.equal(at(s8, 'g1').char, 'hondaTadakatsu');
  assert.equal(at(s8, 'e8').char, 'ashoka'); assert.equal(at(s8, 'b8').char, 'chandragupta'); assert.equal(at(s8, 'd8').char, 'asandhimitra');
  // V3 §2.9: 8×8 only — the second standard match swaps the armies (was 6×6) and a non-8×8 board is refused
  const s6 = E.newMatch({ board: 'sekigahara8', tier: 2, seed: 9, armies: { p1: 'maurya', p2: 'tokugawa' } });
  assert.equal(s6.board.filter(Boolean).length, 32);
  assert.equal(rank(s6, 1), 'RNBQKBNR');
  assert.equal(at(s6, 'e1').char, 'ashoka'); assert.equal(at(s6, 'c1').char, 'dhanvin'); assert.equal(at(s6, 'e8').char, 'ieyasu');
  assert.throws(() => E.newMatch({ board: 'dhauli6', tier: 2 }), /unknown board/);
  assert.deepEqual(D.BOARDS.sekigahara8.forts, ['c4', 'f4', 'c5', 'f5']);
  const fort = mk([{ sq: 'c3', cls: 'R' }], [{ sq: 'c4', cls: 'P' }]);
  assert.ok(E.odds(fort, 'c3', 'c4').breakdown.some(x => x.label === 'Fort' && x.value === -1));
  const fort6 = mk([{ sq: 'f3', cls: 'R' }], [{ sq: 'f4', cls: 'P' }]);
  assert.ok(E.odds(fort6, 'f3', 'f4').breakdown.some(x => x.label === 'Fort'));
  assert.ok(!E.odds(mk([{ sq: 'c3', cls: 'R' }], [{ sq: 'c4', cls: 'P' }], { board: 'skirmish8', mode: 'skirmish', skirmish: {} }), 'c3', 'c4').breakdown.some(x => x.label === 'Fort'), 'skirmish8 has no forts');
  assert.ok(!E.odds(mk([{ sq: 'c3', cls: 'R' }], [{ sq: 'c4', cls: 'P' }], { tier: 1 }), 'c3', 'c4').breakdown.some(x => x.label === 'Fort'));
  for (const s of [s8, s6]) {
    assert.equal(s.players.p1.spirit, 2, 'P1 1 + Dawn');
    assert.equal(s.players.p2.spirit, 2, 'P2 starts at 2');
    assert.equal(s.players.p1.hand.length, 4); assert.equal(s.players.p2.hand.length, 4);
    assert.equal(s.players.p1.deck.length, 4);
    const mv = E.legalActions(s).find(a => a.type === 'move');
    const r = E.apply(s, mv);
    assert.equal(r.state.players.p2.spirit, 3, 'P2 2 + Dawn');
    assert.ok(r.events.some(e => e.t === 'spirit' && e.reason === 'dawn' && e.side === 'p2'));
  }
  // decks are the starters, shuffled with mulberry32(seed ^ 0x5EED ^ sideIdx)
  const exp = BC.rng.shuffled(D.ARMIES.tokugawa.starter, (9 ^ 0x5EED ^ 0) >>> 0);
  assert.deepEqual(s8.players.p1.hand.concat(s8.players.p1.deck), exp);
  const t1 = E.newMatch({ board: 'sekigahara8', tier: 1, seed: 9 });
  assert.equal(t1.players.p1.spirit, 0); assert.equal(t1.players.p1.hand.length, 0);
});

test('15a. Royal Road far-rank refusal; Turncoat pawn never promotes; Arrow Storm needs a nearby Bishop', () => {
  const rr = E.setHand(mk([{ sq: 'a7', cls: 'P', moved: true }, { sq: 'b6', cls: 'P', moved: true }, { sq: 'h1', cls: 'K' }], [{ sq: 'h8', cls: 'K' }],
    { armies: { p1: 'maurya', p2: 'tokugawa' } }), 'p1', ['royalRoad'], 6);
  const t = BC.cards.CARD_FX.royalRoad.targets(rr, 'p1').map(x => x[0]);
  assert.deepEqual(t, ['b6']);
  assert.throws(() => E.apply(rr, { type: 'card', id: 'royalRoad', targets: ['a7'] }));
  const r0 = E.apply(rr, { type: 'card', id: 'royalRoad', targets: ['b6'] });
  assert.equal(at(r0.state, 'b7').cls, 'P'); assert.equal(at(r0.state, 'b7').promoted, null);
  // Turncoat
  let s = E.setHand(mk([{ sq: 'c6', cls: 'R' }, { sq: 'a1', cls: 'K' }], [{ sq: 'd7', cls: 'P' }, { sq: 'h8', cls: 'K' }], { tier: 3 }), 'p1', [], 5);
  let r = E.apply(s, { type: 'commander', targets: ['d7'] });
  assert.equal(at(r.state, 'd7').side, 'p1'); assert.equal(at(r.state, 'd7').turncoat, true);
  assert.equal(E.legalMoves(r.state, 'd7').length, 0, 'exhausted this turn');
  r = E.apply(r.state, { type: 'move', from: 'a1', to: 'a2' });
  r = E.apply(r.state, { type: 'move', from: 'h8', to: 'g8' });
  const lm = E.legalMoves(r.state, 'd7');
  assert.ok(lm.some(m => m.to === 'd8' && !m.promo));
  r = E.apply(r.state, { type: 'move', from: 'd7', to: 'd8' });
  assert.equal(at(r.state, 'd8').cls, 'P');
  assert.equal(E.legalMoves(E.apply(r.state, { type: 'move', from: 'g8', to: 'h8' }).state, 'd8').length, 0, 'a Turncoat pawn stops on the far rank');
  // Arrow Storm
  s = E.setHand(mk([{ sq: 'c1', cls: 'B' }, { sq: 'h1', cls: 'K' }], [{ sq: 'h8', cls: 'K' }, { sq: 'e3', cls: 'P' }]), 'p1', ['arrowStorm'], 6);
  const blocks = BC.cards.CARD_FX.arrowStorm.targets(s, 'p1').map(x => x[0]);
  assert.ok(blocks.length > 0);
  blocks.forEach(a => {
    const c = BC.util.sqToCR(a), sqs = [[0, 0], [1, 0], [0, 1], [1, 1]].map(d => (c.r + d[1]) * 8 + c.c + d[0]);
    assert.ok(sqs.some(q => BC.util.cheb(q, ix(s, 'c1'), 8) <= 2), 'block ' + a + ' within 2 of the Bishop');
  });
  assert.ok(!blocks.includes('f6'));
  assert.ok(E.legalActions(s).filter(a => a.id === 'arrowStorm').every(a => blocks.includes(a.targets[0])));
  s = E.setHand(mk([{ sq: 'c1', cls: 'N' }, { sq: 'h1', cls: 'K' }], [{ sq: 'h8', cls: 'K' }, { sq: 'e3', cls: 'P' }]), 'p1', ['arrowStorm'], 6);
  assert.deepEqual(BC.cards.CARD_FX.arrowStorm.targets(s, 'p1'), []);
  assert.equal(E.canPlay(s, 'arrowStorm').ok, false);
  assert.throws(() => E.apply(s, { type: 'card', id: 'arrowStorm', targets: ['d2'] }));
});

test('16. One card per turn, only before the action; Commander once per match and counts as the card', () => {
  let s = E.setHand(mk([{ sq: 'e1', cls: 'K' }, { sq: 'c3', cls: 'P' }, { sq: 'a2', cls: 'P' }], [{ sq: 'e8', cls: 'K' }, { sq: 'd4', cls: 'P' }, { sq: 'h7', cls: 'P' }]),
    'p1', ['sekigaharaFog', 'katanaStrike', 'hatamotoGuard', 'teppoVolley'], 6);
  let r = E.apply(s, { type: 'card', id: 'sekigaharaFog', targets: [] });
  assert.equal(r.state.turn, 'p1', 'a card does not end the turn');
  assert.equal(r.state.players.p1.spirit, 4);
  assert.throws(() => E.apply(r.state, { type: 'card', id: 'hatamotoGuard', targets: [] }), /one card per turn/);
  assert.throws(() => E.apply(r.state, { type: 'attack', from: 'c3', to: 'd4', strike: 'katanaStrike', face: 10 }), /one card per turn/);
  assert.ok(!E.legalActions(r.state).some(a => a.type === 'card' || a.strike));
  r = E.apply(r.state, { type: 'move', from: 'a2', to: 'a3' });
  assert.equal(r.state.turn, 'p2', 'the action ends the turn');
  assert.throws(() => E.apply(r.state, { type: 'card', id: 'hatamotoGuard', targets: [] }));
  // Commander (Tier 3)
  s = E.setHand(mk([{ sq: 'e1', cls: 'K' }, { sq: 'c3', cls: 'P' }, { sq: 'a2', cls: 'P' }], [{ sq: 'e8', cls: 'K' }, { sq: 'd4', cls: 'P' }, { sq: 'h7', cls: 'P' }], { tier: 3 }),
    'p1', ['sekigaharaFog', 'katanaStrike', 'hatamotoGuard', 'teppoVolley'], 6);
  assert.ok(E.legalActions(s).some(a => a.type === 'commander'));
  assert.throws(() => E.apply(mk([{ sq: 'c3', cls: 'P' }], [{ sq: 'd4', cls: 'P' }], { tier: 2 }), { type: 'commander', targets: ['d4'] }), /Tier 3/);
  r = E.apply(s, { type: 'commander', targets: ['d4'] });
  assert.equal(r.state.players.p1.cpUsed, true);
  assert.equal(r.state.players.p1.spirit, 1);
  assert.throws(() => E.apply(r.state, { type: 'card', id: 'sekigaharaFog', targets: [] }), /one card per turn/);
  r = E.apply(r.state, { type: 'move', from: 'a2', to: 'a3' });
  r = E.apply(r.state, { type: 'move', from: 'h7', to: 'h6' });
  const s2 = E.clone(r.state); s2.players.p1.spirit = 6;
  assert.ok(!E.legalActions(s2).some(a => a.type === 'commander'));
  assert.throws(() => E.apply(s2, { type: 'commander', targets: [] }), /already used/);
});

test('17. WP target ends the game at once (10 / 7); simultaneous → higher, tie → defender', () => {
  let s = mk([{ sq: 'd4', cls: 'Q' }, { sq: 'h1', cls: 'K' }], [{ sq: 'd5', cls: 'P' }, { sq: 'h8', cls: 'K' }]);
  s = E.clone(s); s.players.p1.wp = 9;
  let r = E.apply(s, { type: 'attack', from: 'd4', to: 'd5', face: 12 });
  assert.deepEqual(E.isOver(r.state), { winner: 'p1', reason: 'wp' });
  assert.ok(r.events.some(e => e.t === 'win'));
  assert.throws(() => E.apply(r.state, { type: 'pass' }), /over/);
  let s6 = mk([{ sq: 'c3', cls: 'Q' }, { sq: 'f1', cls: 'K' }], [{ sq: 'c4', cls: 'P' }, { sq: 'f8', cls: 'K' }]);
  s6 = E.clone(s6); s6.players.p1.wp = 8;
  assert.equal(E.apply(s6, { type: 'attack', from: 'c3', to: 'c4', face: 12 }).state.over, null, '8 + 1 < 10');
  s6.players.p1.wp = 9;
  assert.equal(E.apply(s6, { type: 'attack', from: 'c3', to: 'c4', face: 12 }).state.over.reason, 'wp');
  // simultaneous: a Clash kills two pawns with both sides at 9
  const both = (p2stars) => {
    const t = E.clone(mk([{ sq: 'd4', cls: 'P' }, { sq: 'h1', cls: 'K' }], [{ sq: 'e5', cls: 'P', stars: p2stars }, { sq: 'h8', cls: 'K' }]));
    t.players.p1.wp = 9; t.players.p2.wp = 9;
    return E.apply(t, { type: 'attack', from: 'd4', to: 'e5', face: faceFor(t, 'd4', 'e5', 'clash') }).state;
  };
  assert.deepEqual(E.isOver(both(0)), { winner: 'p2', reason: 'wp' }, 'tie → defender');
  assert.deepEqual(E.isOver(both(1)), { winner: 'p1', reason: 'wp' }, 'higher WP wins');
});

test('18. Dusk after round 24: WP + forts + enemy King wounds (Tier 1: WP); tie → King\'s Duel', () => {
  function dusk(board, tier, kingHp, duel) {
    const N = 8;
    const fortSq = 'f5';
    let s = E.clone(mk([{ sq: 'a1', cls: 'K', hp: kingHp, armour: kingHp === 3 }, { sq: 'b1', cls: 'P' }],
      [{ sq: 'a' + N, cls: 'K', stars: 0 }, { sq: fortSq, cls: 'R' }, { sq: 'h7'.replace('h', N === 6 ? 'f' : 'h').replace('7', String(N - 1)), cls: 'P' }],
      { board, tier }));
    s.round = D.BOARDS[board].dusk; s.turn = 'p2';
    s.players.p1.wp = 3; s.players.p2.wp = 1;
    const mv = { type: 'move', from: 'a' + N, to: 'b' + N };
    if (duel) mv.duel = duel;
    return { s, r: E.apply(s, mv) };
  }
  let { s, r } = dusk('sekigahara8', 2, 1, null);
  assert.equal(E.duskScore(s, 'p1'), 3);
  assert.equal(E.duskScore(s, 'p2'), 1 + 1 + 2);
  assert.deepEqual(E.isOver(r.state), { winner: 'p2', reason: 'dusk' });
  ({ r } = dusk('sekigahara8', 1, 1, null));
  assert.deepEqual(E.isOver(r.state), { winner: 'p1', reason: 'dusk' }, 'Tier 1 counts WP only');
  ({ s, r } = dusk('sekigahara8', 2, 2, [5, 5, 12, 8]));
  assert.equal(E.duskScore(s, 'p2'), 3);
  assert.deepEqual(E.isOver(r.state), { winner: 'p1', reason: 'duel' });
  const duel = r.events.find(e => e.t === 'duel');
  assert.deepEqual(duel.rolls, [{ p1: 5, p2: 5 }, { p1: 12, p2: 8 }]);
  ({ r } = dusk('sekigahara8', 2, 2, [3, 19]));
  assert.deepEqual(E.isOver(r.state), { winner: 'p2', reason: 'duel' });
  // no Dusk one round earlier
  ({ s } = dusk('sekigahara8', 2, 2, null));
  const early = E.clone(s); early.round = 23;
  assert.equal(E.apply(early, { type: 'move', from: 'a8', to: 'b8' }).state.over, null);
  // V3 tier: no Dusk at all (the clock ends the match instead)
  const v3 = E.clone(E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 5, setup: { p1: [{ sq: 'a1', cls: 'K' }], p2: [{ sq: 'a8', cls: 'K' }] } }));
  v3.round = 24; v3.turn = 'p2';
  assert.equal(E.apply(v3, { type: 'move', from: 'a8', to: 'b8' }).state.over, null);
});

test('19. Both Kings die in one Clash → the defender\'s side wins', () => {
  const s = mk([{ sq: 'd4', cls: 'K', hp: 1, armour: false }], [{ sq: 'd5', cls: 'K', hp: 1, armour: false }]);
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'd5', face: faceFor(s, 'd4', 'd5', 'clash') });
  assert.deepEqual(E.isOver(r.state), { winner: 'p2', reason: 'regicide' });
});

test('20. Lessons (V3 §4.3, both armies): legal positions, roster names, goals count actions, no cards, no clock, no forced faces', () => {
 for (const army of ['tokugawa', 'maurya']) {
  const cfg = id => D.lessonCfg(id, army);
  // lesson 1: the Knight walks b1 → c3 → a4 → c5 (the flag); the AI only moves its King
  let s = E.newMatch(cfg('move'));
  assert.equal(s.players.p1.hand.length, 0); assert.equal(s.players.p1.spirit, 0);
  assert.ok(!E.legalActions(s).some(a => a.type === 'card' || a.strike), 'cards are off in lessons');
  assert.deepEqual(E.lessonState(s, 'move'), { done: false, failed: false, have: 0, need: 1 });
  const kingMove = st => { const a = BC.ai.choose(st, 'rookie', null, { onlyCls: ['K'] }); assert.equal(at(st, a.from).cls, 'K', 'aiOnly K'); return E.apply(st, a).state; };
  s = E.apply(s, { type: 'move', from: 'b1', to: 'c3' }).state; s = kingMove(s);
  s = E.apply(s, { type: 'move', from: 'c3', to: 'a4' }).state;
  assert.equal(E.lessonState(s, 'move').done, false, 'a4 is not the flag');
  s = kingMove(s);
  s = E.apply(s, { type: 'move', from: 'a4', to: 'c5' }).state;
  assert.equal(E.lessonState(s, 'move').done, true);
  // lesson 2: two attacks resolved, whatever the outcome (true seeded faces: no face is forced)
  s = E.newMatch(cfg('fight'));
  // V4 §4.2 (lessons moved to tier v4): the coach line tut.pct4 shows the real K.O. % of an even Pawn fight (171/400)
  const ko = Math.round(E.odds(s, 'd4', 'e5').ko * 100);
  assert.equal(ko, 43, 'the coach line tut.pct4 shows the real 43%');
  s = E.apply(s, { type: 'attack', from: 'd4', to: 'e5' }).state;
  assert.equal(E.lessonState(s, 'fight').have, 1);
  if (!s.over) s = kingMove(s);
  const atk = E.legalActions(s).find(a => a.type === 'attack');
  assert.ok(atk, 'a second attack exists');
  s = E.apply(s, atk).state;
  assert.equal(E.lessonState(s, 'fight').done, true);
  // lesson 3: the bar reads 4, after one move + the reply it is full, and one special finishes the lesson
  s = E.newMatch(cfg('special'));
  assert.equal(s.players.p1.elixir, 4); assert.equal(s.cfg.clock, null);
  s = E.apply(s, { type: 'move', from: 'e1', to: 'f1' }).state; s = kingMove(s);
  assert.equal(s.players.p1.elixir, 5);
  assert.ok(E.legalActions(s, { specials: true }).some(a => a.special));
  const sa = E.legalActions(s, { specials: true }).find(a => a.special);
  s = E.apply(s, sa).state;
  assert.equal(s.players.p1.elixir, 0); assert.equal(E.lessonState(s, 'special').done, true);
  // lesson 4: the enemy King starts armoured; your King K.O.'d fails the lesson
  s = E.newMatch(cfg('win'));
  assert.equal(at(s, 'e8').armour, true); assert.equal(at(s, 'e8').hp, 4);   // V4 §1.2: King 4 ❤
  const dead = E.clone(s); dead.board[ix(dead, 'g1')] = null;
  assert.equal(E.lessonState(dead, 'win').failed, true);
 }
});

test('Chronicle reads cause → effect: the attack line comes before the death it caused (and Dusk stays on round 24)', () => {
  let s = E.newMatch({ board: 'sekigahara8', tier: 1, seed: 3, setup: { p1: { K: 'e1', P: ['d4'] }, p2: { K: 'e8', P: ['e5'] } } });
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e5', face: 14 });
  const kinds = r.state.log.map(l => l.kind);
  assert.ok(kinds.indexOf('combat') >= 0 && kinds.indexOf('death') > kinds.indexOf('combat'), kinds.join(','));
  let d = E.newMatch({ board: 'sekigahara8', tier: 1, seed: 5 });
  d = E.clone(d); d.round = D.BOARDS.sekigahara8.dusk; d.turn = 'p2';
  const q = E.legalActions(d).find(a => a.type === 'move');
  const end = E.apply(d, q).state;
  assert.ok(end.over, 'Dusk ends the match');
  assert.equal(end.round, D.BOARDS.sekigahara8.dusk, 'the round counter does not read 25/24');
});
