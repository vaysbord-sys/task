'use strict';
// BUILD_SPEC §12.1 cards.test.js — one fixture per card / commander / skill / stratagem; C5 limits (GDD §3.9, §8.1)
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data, FX = BC.cards;

const TK = { p1: 'tokugawa', p2: 'maurya' }, MR = { p1: 'maurya', p2: 'tokugawa' };
function mk(p1, p2, armies, cfg) {
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 2, seed: 21, armies: armies || TK, setup: { p1, p2 } }, cfg || {}));
}
function hand(s, cards, spirit, side) { return E.setHand(s, side || s.turn, cards, spirit == null ? 6 : spirit); }
function sk(p1, p2, extra) {
  return E.newMatch({ board: 'skirmish8', tier: 1, mode: 'skirmish', seed: 4, armies: { p1: 'crew', p2: 'west' },
    skirmish: Object.assign({ initiator: 'p1', cap: 12, levels: true, terrain: {} }, extra || {}), setup: { p1, p2 } });
}
const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
const combat = r => r.events.find(e => e.t === 'combat');
function faceFor(s, from, to, band, opts) { const f = E.odds(s, from, to, opts || {}).faces[band][0]; assert.ok(f, 'face for ' + band); return f; }
function attack(s, from, to, band, extra) {
  extra = extra || {};
  return E.apply(s, Object.assign({ type: 'attack', from, to, face: faceFor(s, from, to, band, extra) }, extra));
}
const play = (s, id, targets, extra) => E.apply(s, Object.assign({ type: 'card', id, targets: targets || [] }, extra || {}));
const lbl = (o, name) => o.breakdown.find(x => x.label === name);
const tgts = (s, id, side) => FX.CARD_FX[id].targets(s, side || s.turn).map(t => t.join('+'));
/** let the side to move make a harmless king step so the turn passes */
function pass(s) {
  const a = E.legalActions(s, { cards: false, strikes: false, fate: false }).find(x => x.type === 'move') || { type: 'pass' };
  return E.apply(s, a).state;
}

// ======================================================= Tokugawa
test('Katana Strike: +2 MOD, paid, card to the deck bottom', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'P' }]), ['katanaStrike'], 3);
  assert.equal(lbl(E.odds(s, 'd4', 'e5', { strike: 'katanaStrike' }), 'Katana Strike').value, 2);
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e5', strike: 'katanaStrike', face: 3 });
  assert.equal(combat(r).mod, 2); assert.equal(combat(r).band, 'clash');
  const P = r.state.players.p1;
  assert.ok(!P.hand.includes('katanaStrike'));
  assert.ok(r.events.some(e => e.t === 'card' && e.id === 'katanaStrike'));
  assert.ok(r.events.some(e => e.t === 'spirit' && e.reason === 'spent' && e.delta === -1));
});

test('Kachidoki: a kill gains 2 Spirit', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'P' }]), ['kachidoki'], 3);
  let r = attack(s, 'd4', 'e5', 'hit', { strike: 'kachidoki' });
  assert.ok(r.events.some(e => e.t === 'spirit' && e.reason === 'kachidoki' && e.delta === 2));
  assert.equal(r.state.players.p1.spirit, 4);
  r = attack(s, 'd4', 'e5', 'repelled', { strike: 'kachidoki' });
  assert.ok(!r.events.some(e => e.reason === 'kachidoki'));
});

test('Naginata Slice: +1 and a Clash damages only the defender', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'R' }]), ['naginataSlice']);
  const o = E.odds(s, 'd4', 'e5', { strike: 'naginataSlice' });
  assert.equal(o.mod, 0);    // pawn 0 + 1 − Rook GRD 1
  assert.equal(o.bleed, 0.05);
  const r = attack(s, 'd4', 'e5', 'clash', { strike: 'naginataSlice' });
  assert.equal(combat(r).dmgAtt, 0); assert.equal(combat(r).dmgDef, 1);
});

test('Samurai Hit: +1 damage on a Hit', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'N' }]), ['samuraiHit']);
  assert.equal(E.odds(s, 'd4', 'e5', { strike: 'samuraiHit' }).kill, 0.70);
  const r = attack(s, 'd4', 'e5', 'hit', { strike: 'samuraiHit' });
  assert.equal(combat(r).dmgDef, 2); assert.equal(combat(r).killedDef, true);
});

test('Teppō Volley: enemy touching your pawns; d20 + pawns ≥ 11 deals 1', () => {
  const s = hand(mk([{ sq: 'c4', cls: 'P' }, { sq: 'e4', cls: 'P' }, { sq: 'a1', cls: 'R' }], [{ sq: 'd5', cls: 'R' }, { sq: 'h8', cls: 'K' }]), ['teppoVolley']);
  assert.deepEqual(tgts(s, 'teppoVolley'), ['d5']);
  let r = play(s, 'teppoVolley', ['d5'], { faces: [9] });
  assert.equal(at(r.state, 'd5').hp, 2);
  const roll = r.events.find(e => e.t === 'roll');
  assert.deepEqual([roll.face, roll.total, roll.ok], [9, 11, true]);
  r = play(s, 'teppoVolley', ['d5'], { faces: [8] });
  assert.equal(at(r.state, 'd5').hp, 3);
  assert.equal(r.state.dieK, 1); assert.equal(r.state.lastRollPly, 0);
  assert.throws(() => play(s, 'teppoVolley', ['h8']));
});

test('Sekigahara Fog: enemy attacks −2 until your next turn', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'P' }, { sq: 'a1', cls: 'K' }], [{ sq: 'e5', cls: 'P' }, { sq: 'h8', cls: 'K' }]), ['sekigaharaFog']);
  let r = play(s, 'sekigaharaFog');
  assert.ok(r.events.some(e => e.t === 'effect' && e.effect.kind === 'modVsOwner'));
  r = E.apply(r.state, { type: 'move', from: 'a1', to: 'a2' });
  assert.equal(lbl(E.odds(r.state, 'e5', 'd4'), 'Sekigahara Fog').value, -2);
  r = E.apply(r.state, { type: 'move', from: 'h8', to: 'g8' });
  assert.ok(r.events.some(e => e.t === 'effectEnd'));
  assert.equal(r.state.effects.length, 0);
});

test('Nagashino Stakes: enemy Knights −4, others unaffected', () => {
  let s = hand(mk([{ sq: 'd4', cls: 'P' }, { sq: 'a1', cls: 'K' }], [{ sq: 'e6', cls: 'N' }, { sq: 'c5', cls: 'B' }, { sq: 'h8', cls: 'K' }]), ['nagashinoStakes']);
  s = E.apply(play(s, 'nagashinoStakes').state, { type: 'move', from: 'a1', to: 'a2' }).state;
  assert.equal(lbl(E.odds(s, 'e6', 'd4'), 'Nagashino Stakes').value, -4);
  assert.equal(lbl(E.odds(s, 'c5', 'd4'), 'Nagashino Stakes'), undefined);
});

test('Fushimi Last Stand: first lethal blow leaves 1♥, then it is spent; never on the King', () => {
  let s = hand(mk([{ sq: 'd4', cls: 'R' }, { sq: 'a1', cls: 'K' }], [{ sq: 'd6', cls: 'Q' }, { sq: 'h8', cls: 'K' }]), ['fushimiLastStand']);
  assert.ok(!tgts(s, 'fushimiLastStand').includes('a1'));
  s = E.apply(play(s, 'fushimiLastStand', ['d4']).state, { type: 'move', from: 'a1', to: 'a2' }).state;
  assert.equal(at(s, 'd4').lastStand, true);
  let r = attack(s, 'd6', 'd4', 'cut');
  assert.equal(at(r.state, 'd4').hp, 1);
  assert.equal(at(r.state, 'd4').lastStand, false);
  assert.ok(r.state.chronicle.some(b => b.key === 'lastStand'));
  // expiry at the owner's next Dawn
  s = hand(mk([{ sq: 'd4', cls: 'R' }, { sq: 'a1', cls: 'K' }], [{ sq: 'h8', cls: 'K' }]), ['fushimiLastStand']);
  s = pass(pass(play(s, 'fushimiLastStand', ['d4']).state));
  assert.equal(at(s, 'd4').lastStand, false);
});

test('Hatamoto Guard: King +2 GRD until your next turn', () => {
  let s = hand(mk([{ sq: 'd4', cls: 'K' }, { sq: 'a2', cls: 'P' }], [{ sq: 'd6', cls: 'R' }, { sq: 'h8', cls: 'K' }]), ['hatamotoGuard']);
  s = E.apply(play(s, 'hatamotoGuard').state, { type: 'move', from: 'a2', to: 'a3' }).state;
  assert.equal(at(s, 'd4').guard, 2);
  assert.equal(lbl(E.odds(s, 'd6', 'd4'), 'Guard').value, -2);
  s = E.apply(s, { type: 'move', from: 'h8', to: 'g8' }).state;
  assert.equal(at(s, 'd4').guard, 0);
  assert.deepEqual(FX.CARD_FX.hatamotoGuard.targets(mk([{ sq: 'd4', cls: 'P' }], []), 'p1'), []);
});

test('Tea Ceremony: heal 1 on up to two wounded pieces', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'R', hp: 1 }, { sq: 'e4', cls: 'Q', hp: 1 }, { sq: 'f4', cls: 'N' }], [{ sq: 'h8', cls: 'K' }]), ['teaCeremony']);
  const t = tgts(s, 'teaCeremony');
  assert.ok(t.includes('d4+e4') && t.includes('d4') && !t.some(x => x.includes('f4')));
  const r = play(s, 'teaCeremony', ['d4', 'e4']);
  assert.equal(at(r.state, 'd4').hp, 2); assert.equal(at(r.state, 'e4').hp, 2);
  assert.deepEqual(tgts(mk([{ sq: 'd4', cls: 'R' }], []), 'teaCeremony', 'p1'), []);
});

test('Minamoto Strike: ignores GRD, Fort and negative Support', () => {
  const s = hand(mk([{ sq: 'c3', cls: 'N' }], [{ sq: 'd5', cls: 'K' }, { sq: 'c6', cls: 'P' }, { sq: 'e6', cls: 'P' }]), ['minamotoStrike']);
  const o0 = E.odds(s, 'c3', 'd5'), o = E.odds(s, 'c3', 'd5', { strike: 'minamotoStrike' });
  assert.equal(o0.mod, 1 - 2 - 2);
  assert.equal(o.mod, 1);
  assert.ok(!lbl(o, 'GRD') && !lbl(o, 'Support'));
  const f = hand(mk([{ sq: 'c3', cls: 'R' }], [{ sq: 'c4', cls: 'R' }]), ['minamotoStrike']);
  assert.equal(E.odds(f, 'c3', 'c4', { strike: 'minamotoStrike' }).mod, 1);
});

test('Tsunami Blow: Rook/Queen only; on a Hit up to 3 others pushed away (chosen)', () => {
  const p2 = [{ sq: 'd5', cls: 'P' }, { sq: 'c6', cls: 'P' }, { sq: 'd6', cls: 'P' }, { sq: 'e6', cls: 'P' }, { sq: 'e5', cls: 'P' }, { sq: 'h8', cls: 'K' }];
  const s = hand(mk([{ sq: 'd1', cls: 'R' }, { sq: 'c4', cls: 'P' }], p2), ['tsunamiBlow']);
  assert.ok(!E.legalActions(s).some(a => a.from === 'c4' && a.strike === 'tsunamiBlow'));
  assert.throws(() => E.apply(s, { type: 'attack', from: 'c4', to: 'd5', strike: 'tsunamiBlow', face: 15 }));
  assert.deepEqual(E.strikeChoices(s, 'd1', 'd5', 'tsunamiBlow').max, 3);
  const r = attack(s, 'd1', 'd5', 'hit', { strike: 'tsunamiBlow', strikeTargets: ['c6', 'e6', 'e5'] });
  assert.equal(at(r.state, 'b7').cls, 'P'); assert.equal(at(r.state, 'f7').cls, 'P'); assert.equal(at(r.state, 'f5').cls, 'P');
  assert.equal(at(r.state, 'd6').cls, 'P', 'not chosen');
  assert.equal(r.events.filter(e => e.t === 'push').length, 3);
});

test('Kōan Gale: enemy non-King within 2 of yours, pushed up to 2 toward home', () => {
  const s = hand(mk([{ sq: 'd3', cls: 'R' }], [{ sq: 'd5', cls: 'N' }, { sq: 'e4', cls: 'K' }, { sq: 'a7', cls: 'P' }]), ['koanGale']);
  const t = tgts(s, 'koanGale');
  assert.deepEqual(t, ['d5']);
  const r = play(s, 'koanGale', ['d5']);
  assert.equal(at(r.state, 'd7').cls, 'N');
});

test('Iga Shinobi: swap two non-Kings within 3; no pawn onto a back rank', () => {
  const s = hand(mk([{ sq: 'd2', cls: 'P' }, { sq: 'd1', cls: 'R' }, { sq: 'e4', cls: 'N' }, { sq: 'h1', cls: 'K' }, { sq: 'h8', cls: 'B' }], [{ sq: 'a8', cls: 'K' }]), ['igaShinobi']);
  const t = tgts(s, 'igaShinobi');
  assert.ok(t.includes('d2+e4') || t.includes('e4+d2'));
  assert.ok(!t.some(x => x.split('+').includes('d1') && x.split('+').includes('d2')), 'pawn would land on rank 1');
  assert.ok(!t.some(x => x.includes('h1')), 'never the King');
  assert.ok(!t.some(x => x.includes('h8')), 'more than 3 away');
  const r = play(s, 'igaShinobi', ['d2', 'e4']);
  assert.equal(at(r.state, 'd2').cls, 'N'); assert.equal(at(r.state, 'e4').cls, 'P');
  assert.ok(r.events.some(e => e.t === 'swap'));
});

test('Arrow Storm: one d20 per enemy in the block, 11+ deals 1; friends untouched', () => {
  const s = hand(mk([{ sq: 'c1', cls: 'B' }, { sq: 'e4', cls: 'P' }], [{ sq: 'd3', cls: 'R' }, { sq: 'e3', cls: 'N' }, { sq: 'd4', cls: 'P' }, { sq: 'h8', cls: 'K' }]), ['arrowStorm']);
  const r = play(s, 'arrowStorm', ['d3'], { faces: [11, 10, 20] });
  assert.equal(r.events.filter(e => e.t === 'roll').length, 3);
  assert.equal(r.state.dieK, 3);
  assert.equal(at(r.state, 'd3').hp, 2); assert.equal(at(r.state, 'e3').hp, 2); assert.equal(at(r.state, 'd4'), null);
  assert.equal(at(r.state, 'e4').hp, 1);
});

// ======================================================= Maurya
test('Chaṇḍāśoka\'s Rage: +3; attacker −1 if the defender survives', () => {
  const s = hand(mk([{ sq: 'd3', cls: 'N' }], [{ sq: 'e5', cls: 'R' }], MR), ['chandashokaRage']);
  assert.equal(E.odds(s, 'd3', 'e5', { strike: 'chandashokaRage' }).mod, 3);
  let r = attack(s, 'd3', 'e5', 'hit', { strike: 'chandashokaRage' });
  assert.equal(at(r.state, 'd3').hp, 1);
  const s2 = hand(mk([{ sq: 'd3', cls: 'N' }], [{ sq: 'e5', cls: 'P' }], MR), ['chandashokaRage']);
  r = attack(s2, 'd3', 'e5', 'hit', { strike: 'chandashokaRage' });
  assert.equal(at(r.state, 'e5').hp, 2);
});

test('Royal Road: an extra 1-square pawn step, not onto the far rank; the turn continues', () => {
  const s = hand(mk([{ sq: 'd2', cls: 'P' }, { sq: 'e2', cls: 'P' }], [{ sq: 'e3', cls: 'P' }, { sq: 'h8', cls: 'K' }], MR), ['royalRoad']);
  assert.deepEqual(tgts(s, 'royalRoad'), ['d2']);
  const r = play(s, 'royalRoad', ['d2']);
  assert.equal(at(r.state, 'd3').cls, 'P'); assert.equal(r.state.turn, 'p1');
});

test('Kautilya\'s Spies: ends enemy Spells, else +1 Spirit', () => {
  let s = mk([{ sq: 'a2', cls: 'P' }], [{ sq: 'h7', cls: 'P' }, { sq: 'h8', cls: 'K' }], MR);
  s = hand(pass(s), ['sekigaharaFog'], 6, 'p2');
  s = play(s, 'sekigaharaFog').state;
  s = E.apply(s, { type: 'move', from: 'h7', to: 'h6' }).state;
  s = hand(s, ['kautilyaSpies'], 3);
  let r = play(s, 'kautilyaSpies');
  assert.equal(r.state.effects.length, 0);
  assert.ok(r.events.some(e => e.t === 'effectEnd'));
  assert.equal(r.state.players.p1.spirit, 2);
  r = play(r.state.effects.length ? r.state : hand(mk([{ sq: 'a2', cls: 'P' }], [], MR), ['kautilyaSpies'], 3), 'kautilyaSpies');
  assert.equal(r.state.players.p1.spirit, 3, '1 paid, 1 gained');
});

test('Arjuna Spirit: Bishop only; two d20, keep the higher', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'B' }, { sq: 'c3', cls: 'P' }], [{ sq: 'e5', cls: 'P' }, { sq: 'b4', cls: 'P' }], MR), ['arjunaSpirit']);
  const o = E.odds(s, 'd4', 'e5', { strike: 'arjunaSpirit' });
  assert.equal(o.advantage, true);
  assert.ok(o.hit > 0.75 && o.p.riposte === 1 / 400);
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e5', strike: 'arjunaSpirit', face: 1, face2: 15 });
  assert.deepEqual(combat(r).faces, [1, 15]); assert.equal(combat(r).band, 'hit');
  assert.equal(r.state.lastRollPly, 0);
  assert.throws(() => E.apply(s, { type: 'attack', from: 'c3', to: 'b4', strike: 'arjunaSpirit', face: 9 }));
});

test('Garuda Kick: +1; a Knight deals +1 on a Hit', () => {
  const s = hand(mk([{ sq: 'd3', cls: 'N' }, { sq: 'f4', cls: 'R' }], [{ sq: 'e5', cls: 'R' }, { sq: 'f6', cls: 'R' }], MR), ['garudaKick']);
  let r = attack(s, 'd3', 'e5', 'hit', { strike: 'garudaKick' });
  assert.equal(combat(r).dmgDef, 3);
  r = attack(s, 'f4', 'f6', 'hit', { strike: 'garudaKick' });
  assert.equal(combat(r).dmgDef, 2);
  assert.equal(lbl(E.odds(s, 'f4', 'f6', { strike: 'garudaKick' }), 'Garuda Kick').value, 1);
});

test('Lotus Bash: Rook/King; a Hit that does not kill pushes 1 away and Stuns', () => {
  const s = hand(mk([{ sq: 'd2', cls: 'R' }, { sq: 'a1', cls: 'K' }], [{ sq: 'd5', cls: 'R' }, { sq: 'h8', cls: 'K' }], MR), ['lotusBash']);
  const r = attack(s, 'd2', 'd5', 'hit', { strike: 'lotusBash' });
  const p = at(r.state, 'd6');
  assert.equal(p.cls, 'R'); assert.equal(p.hp, 1); assert.equal(p.status.stun, true);
  assert.equal(E.legalMoves(r.state, 'd6').length, 0, 'stunned on its owner\'s turn');
  const s2 = E.apply(r.state, { type: 'move', from: 'h8', to: 'g8' }).state;
  assert.equal(at(s2, 'd6').status.stun, false);
});

test('Lotus Bash vs an armoured King against the wall: the push cannot finish him in the same attack', () => {
  const s = hand(mk([{ sq: 'e6', cls: 'R' }, { sq: 'a1', cls: 'K' }], [{ sq: 'e8', cls: 'K' }, { sq: 'a7', cls: 'P' }], MR), ['lotusBash']);
  const r = attack(s, 'e6', 'e8', 'hit', { strike: 'lotusBash' });
  assert.ok(r.events.some(e => e.t === 'push' && e.blocked));
  assert.equal(at(r.state, 'e8').hp, 1);
  assert.equal(r.state.over, null);
});

test('Tiger Rage: +2 per missing heart, max +4', () => {
  const s = hand(mk([{ sq: 'd2', cls: 'R', hp: 1 }, { sq: 'f3', cls: 'R', hp: 2 }], [{ sq: 'd5', cls: 'P' }, { sq: 'f6', cls: 'P' }], MR), ['tigerRage']);
  assert.equal(lbl(E.odds(s, 'd2', 'd5', { strike: 'tigerRage' }), 'Tiger Rage').value, 4);
  assert.equal(lbl(E.odds(s, 'f3', 'f6', { strike: 'tigerRage' }), 'Tiger Rage').value, 2);
});

test('Samsara Spin: hit and run to a chosen empty adjacent square', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R' }, { sq: 'h8', cls: 'K' }], MR), ['samsaraSpin']);
  assert.ok(E.strikeChoices(s, 'd4', 'd6', 'samsaraSpin').squares.includes('c3'));
  let r = attack(s, 'd4', 'd6', 'hit', { strike: 'samsaraSpin', strikeTargets: ['c3'] });
  assert.equal(at(r.state, 'c3').cls, 'R'); assert.equal(at(r.state, 'd4'), null);
  r = attack(hand(mk([{ sq: 'd4', cls: 'R' }], [{ sq: 'd5', cls: 'P' }], MR), ['samsaraSpin']), 'd4', 'd5', 'hit', { strike: 'samsaraSpin', strikeTargets: ['c3'] });
  assert.equal(at(r.state, 'd5').cls, 'R', 'moved in, so no spin');
});

test('Lion Capital Banner: +1; a kill gives +1 extra ★', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'P' }], MR), ['lionCapital']);
  const r = attack(s, 'd4', 'e5', 'hit', { strike: 'lionCapital' });
  assert.equal(at(r.state, 'e5').stars, 2);
});

test('Strī Bodyguard: King +2 GRD until your next turn and heals 1', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'K', hp: 2, armour: false }], [{ sq: 'h8', cls: 'K' }], MR), ['striBodyguard']);
  const r = play(s, 'striBodyguard');
  assert.equal(at(r.state, 'd4').guard, 2); assert.equal(at(r.state, 'd4').hp, 3);
});

test('Dhamma Shield: attacks against one piece −3', () => {
  let s = hand(mk([{ sq: 'd4', cls: 'R' }, { sq: 'e4', cls: 'R' }, { sq: 'a1', cls: 'K' }], [{ sq: 'd6', cls: 'R' }, { sq: 'e6', cls: 'R' }, { sq: 'h8', cls: 'K' }], MR), ['dhammaShield']);
  s = E.apply(play(s, 'dhammaShield', ['d4']).state, { type: 'move', from: 'a1', to: 'a2' }).state;
  assert.equal(lbl(E.odds(s, 'd6', 'd4'), 'Dhamma Shield').value, -3);
  assert.equal(lbl(E.odds(s, 'e6', 'e4'), 'Dhamma Shield'), undefined);
});

test('Guru\'s Blessing: heal 2 on one wounded piece', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'R', hp: 1 }, { sq: 'e4', cls: 'Q', hp: 1 }], [], MR), ['gurusBlessing']);
  assert.equal(at(play(s, 'gurusBlessing', ['d4']).state, 'd4').hp, 3);
  assert.equal(at(play(s, 'gurusBlessing', ['e4']).state, 'e4').hp, 2);
});

test('Elephant Stampede: Knight only; on a Hit up to 2 chosen others take 1', () => {
  const p2 = [{ sq: 'e5', cls: 'R' }, { sq: 'f5', cls: 'R' }, { sq: 'f6', cls: 'R' }, { sq: 'e6', cls: 'R' }];
  const s = hand(mk([{ sq: 'd3', cls: 'N' }, { sq: 'e4', cls: 'R' }], p2, MR), ['elephantStampede']);
  assert.ok(!E.legalActions(s).some(a => a.from === 'e4' && a.strike));
  const r = attack(s, 'd3', 'e5', 'hit', { strike: 'elephantStampede', strikeTargets: ['f6', 'e6'] });
  assert.equal(at(r.state, 'f6').hp, 2); assert.equal(at(r.state, 'e6').hp, 2); assert.equal(at(r.state, 'f5').hp, 3);
});

test('Monsoon of Kalinga: enemy B/R/Q move and attack at most 2 squares', () => {
  let s = hand(mk([{ sq: 'a1', cls: 'K' }, { sq: 'd2', cls: 'P' }], [{ sq: 'd8', cls: 'R' }, { sq: 'h8', cls: 'Q' }, { sq: 'a8', cls: 'K' }], MR), ['monsoonKalinga']);
  const before = E.legalMoves(pass(s), 'd8').length;
  s = E.apply(play(s, 'monsoonKalinga').state, { type: 'move', from: 'a1', to: 'b1' }).state;
  assert.ok(E.legalMoves(s, 'd8').every(m => BC.util.cheb(ix(s, m.to), ix(s, 'd8'), 8) <= 2));
  assert.ok(E.legalMoves(s, 'd8').length < before);
  assert.ok(!E.legalMoves(s, 'd8').some(m => m.to === 'd2'));
});

test('Kali Kill: a Hit destroys a non-King; vs a King +1 damage (armour applies)', () => {
  let s = hand(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'R' }], MR), ['kaliKill']);
  let r = attack(s, 'd4', 'e5', 'hit', { strike: 'kaliKill' });
  assert.equal(combat(r).killedDef, true);
  s = hand(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'K' }], MR), ['kaliKill']);
  r = attack(s, 'd4', 'e5', 'hit', { strike: 'kaliKill' });
  assert.equal(combat(r).dmgRolled, 2); assert.equal(at(r.state, 'e5').hp, 1);
  s = hand(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'K', armour: false }], MR), ['kaliKill']);
  assert.equal(at(attack(s, 'd4', 'e5', 'hit', { strike: 'kaliKill' }).state, 'e5').hp, 1);
});

// ======================================================= Commander Powers
test('Kobayakawa Defects: Pawn or 1♥ Knight/Bishop touching yours; refuses a 2♥ Knight and a King', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'R' }, { sq: 'a1', cls: 'K' }],
    [{ sq: 'd5', cls: 'N' }, { sq: 'e5', cls: 'N', hp: 1 }, { sq: 'c5', cls: 'P' }, { sq: 'e4', cls: 'K' }, { sq: 'c3', cls: 'B', hp: 1 }, { sq: 'h7', cls: 'P' }], TK, { tier: 3 }), [], 5);
  const t = FX.COMMANDER_FX.kobayakawaDefects.targets(s, 'p1').map(x => x[0]).sort();
  assert.deepEqual(t, ['c3', 'c5', 'e5']);
  assert.throws(() => E.apply(s, { type: 'commander', targets: ['d5'] }));
  assert.throws(() => E.apply(s, { type: 'commander', targets: ['e4'] }));
  const r = E.apply(s, { type: 'commander', targets: ['e5'] });
  const p = at(r.state, 'e5');
  assert.deepEqual([p.side, p.army, p.turncoat, p.hp], ['p1', 'tokugawa', true, 1]);
  assert.ok(r.events.some(e => e.t === 'turncoat'));
  assert.ok(r.state.chronicle.some(b => b.key === 'turncoat'));
  assert.ok(!E.legalActions(r.state).some(a => a.from === 'e5'), 'cannot be the Action this turn');
});

test('Dhamma Vijaya: heal up to 3; enemies touching the King are Pacified', () => {
  const s = hand(mk([{ sq: 'd4', cls: 'K' }, { sq: 'a1', cls: 'R', hp: 1 }, { sq: 'b1', cls: 'R', hp: 2 }],
    [{ sq: 'd5', cls: 'P' }, { sq: 'e5', cls: 'R' }, { sq: 'f6', cls: 'N' }, { sq: 'h8', cls: 'K' }], MR, { tier: 3 }), [], 5);
  const r = E.apply(s, { type: 'commander', targets: ['a1', 'b1'] });
  assert.equal(at(r.state, 'a1').hp, 2); assert.equal(at(r.state, 'b1').hp, 3);
  assert.equal(at(r.state, 'e5').status.pacified, true);
  assert.equal(at(r.state, 'd5').status.pacified, true);
  assert.equal(at(r.state, 'f6').status.pacified, false);
  const opp = E.apply(r.state, { type: 'move', from: 'a1', to: 'a2' }).state;     // the enemy's turn
  assert.ok(!E.legalMoves(opp, 'e5').some(m => m.type === 'attack'));
  assert.ok(E.legalMoves(opp, 'e5').some(m => m.type === 'move'), 'pacified pieces still move');
  assert.ok(!E.legalActions(opp).some(a => a.type === 'attack' && (a.from === 'e5' || a.from === 'd5')));
  const after = E.apply(opp, { type: 'move', from: 'h8', to: 'g8' }).state;
  assert.equal(at(after, 'e5').status.pacified, false);
  assert.throws(() => E.apply(s, { type: 'commander', targets: ['a1', 'b1', 'd4', 'c1'] }));
});

// ======================================================= skills (skirmish)
test('Sutemi: +3; if the target survives the pawn is removed (captured by the defender\'s side)', () => {
  const s = sk([{ sq: 'c1', cls: 'K', crewUid: 'hero' }, { sq: 'c3', cls: 'P', skills: ['sutemi'] }], [{ sq: 'd4', cls: 'R', leader: true }, { sq: 'a6', cls: 'P' }, { sq: 'b6', cls: 'P' }]);
  assert.ok(E.legalActions(s).some(a => a.skill === 'sutemi'));
  assert.equal(lbl(E.odds(s, 'c3', 'd4', { skill: 'sutemi' }), 'Sutemi').value, 3);
  const r = E.apply(s, { type: 'attack', from: 'c3', to: 'd4', skill: 'sutemi', face: 10 });
  assert.equal(at(r.state, 'c3'), null);
  assert.equal(r.state.players.p2.wp, 1);
  assert.equal(r.state.players.p1.skillUses['p1-c3:sutemi'], 1);
});

test('Long Shaft: orthogonal attack 2 away over an empty square, as a Volley', () => {
  const s = sk([{ sq: 'c1', cls: 'K' }, { sq: 'c3', cls: 'B', skills: ['longShaft'] }], [{ sq: 'c5', cls: 'P', leader: true }, { sq: 'a6', cls: 'P' }, { sq: 'e3', cls: 'P' }]);
  const lm = E.legalMoves(s, 'c3');
  assert.ok(lm.some(m => m.to === 'c5' && m.type === 'attack'));
  assert.ok(lm.some(m => m.to === 'e3' && m.type === 'attack'));
  const o = E.odds(s, 'c3', 'c5');
  assert.equal(o.ranged, true); assert.equal(o.p.riposte, 0);
  const blocked = sk([{ sq: 'c1', cls: 'K' }, { sq: 'c3', cls: 'B', skills: ['longShaft'] }, { sq: 'c4', cls: 'P' }], [{ sq: 'c5', cls: 'P', leader: true }]);
  assert.ok(!E.legalMoves(blocked, 'c3').some(m => m.to === 'c5'));
});

test('Yabusame: after an attack, if he survives and did not move in, he may move 1', () => {
  const s = sk([{ sq: 'c1', cls: 'K' }, { sq: 'c3', cls: 'N', skills: ['yabusame'] }], [{ sq: 'd5', cls: 'R', leader: true }, { sq: 'a6', cls: 'P' }]);
  const r = E.apply(s, { type: 'attack', from: 'c3', to: 'd5', face: 10, skillTarget: 'b3' });
  assert.equal(at(r.state, 'b3').cls, 'N'); assert.equal(at(r.state, 'd5').hp, 1);
  assert.ok(r.events.some(e => e.t === 'move' && e.source === 'yabusame'));
});

test('Ninety Winters: the first Hit or Clash against him becomes Repelled', () => {
  let s = sk([{ sq: 'c1', cls: 'K' }, { sq: 'c3', cls: 'R', skills: ['ninetyWinters'] }], [{ sq: 'c5', cls: 'R', leader: true }, { sq: 'a6', cls: 'P' }]);
  s = pass(s);
  assert.equal(E.odds(s, 'c5', 'c3').p.hit, 0);
  let r = E.apply(s, { type: 'attack', from: 'c5', to: 'c3', face: 15 });
  assert.equal(combat(r).band, 'repelled'); assert.equal(combat(r).ninetyWinters, true);
  r = E.apply(pass(r.state), { type: 'attack', from: 'c5', to: 'c3', face: 15 });
  assert.equal(combat(r).band, 'hit');
});

test('Kabuki Swap: as the action, swap with a friendly piece within 2; once', () => {
  const s = sk([{ sq: 'c1', cls: 'K', crewUid: 'hero', skills: ['kabukiSwap'] }, { sq: 'e3', cls: 'P' }, { sq: 'f3', cls: 'P' }], [{ sq: 'd6', cls: 'R', leader: true }, { sq: 'a6', cls: 'P' }]);
  assert.ok(E.legalActions(s).some(a => a.type === 'skill' && a.id === 'kabukiSwap' && a.to === 'e3'));
  assert.ok(!E.legalActions(s).some(a => a.type === 'skill' && a.to === 'f3'));
  let r = E.apply(s, { type: 'skill', id: 'kabukiSwap', from: 'c1', to: 'e3' });
  assert.equal(at(r.state, 'e3').cls, 'K'); assert.equal(at(r.state, 'c1').cls, 'P'); assert.equal(r.state.turn, 'p2');
  const s2 = pass(r.state);
  assert.throws(() => E.apply(s2, { type: 'skill', id: 'kabukiSwap', from: 'e3', to: 'c1' }), /already used/);
});

test('Niten: after a kill, attack again immediately (then the turn ends)', () => {
  const s = sk([{ sq: 'c1', cls: 'K', crewUid: 'hero', skills: ['niten'] }, { sq: 'c3', cls: 'Q', skills: ['niten'] }],
    [{ sq: 'c4', cls: 'P' }, { sq: 'd5', cls: 'P' }, { sq: 'f6', cls: 'R', leader: true }, { sq: 'a6', cls: 'P' }, { sq: 'b6', cls: 'P' }, { sq: 'e6', cls: 'P' }]);
  let r = E.apply(s, { type: 'attack', from: 'c3', to: 'c4', face: 12 });
  assert.equal(r.state.turn, 'p1');
  assert.deepEqual(r.state.pending && r.state.pending.kind, 'niten');
  const acts = E.legalActions(r.state);
  assert.ok(acts.every(a => a.type === 'pass' || (a.type === 'attack' && a.from === 'c4')));
  assert.ok(acts.some(a => a.to === 'd5'));
  r = E.apply(r.state, { type: 'attack', from: 'c4', to: 'd5', face: 12 });
  assert.equal(r.state.turn, 'p2');
  assert.equal(r.state.pending, null);
  assert.equal(r.state.players.p1.skillUses['p1-c3:niten'], 1);
});

test('Arquebus shot: straight line ≤3, blocked by pieces, +2 MOD, ranged, no move-in; limited shots', () => {
  const s = sk([{ sq: 'c1', cls: 'K', crewUid: 'hero', skills: ['arquebus'] }, { sq: 'd2', cls: 'P' }],
    [{ sq: 'c4', cls: 'P' }, { sq: 'e3', cls: 'P' }, { sq: 'c6', cls: 'R', leader: true }], { shots: 1 });
  const shots = E.legalActions(s).filter(a => a.type === 'skill' && a.id === 'arquebus').map(a => a.to).sort();
  assert.deepEqual(shots, ['c4']);
  assert.equal(lbl(E.odds(s, 'c1', 'c4', { shot: true }), 'Arquebus').value, 2);
  const r = E.apply(s, { type: 'skill', id: 'arquebus', from: 'c1', to: 'c4', face: 12 });
  assert.equal(combat(r).ranged, true); assert.equal(at(r.state, 'c4'), null); assert.equal(at(r.state, 'c1').cls, 'K');
  const r2 = E.apply(s, { type: 'skill', id: 'arquebus', from: 'c1', to: 'c4', face: 1 });
  assert.equal(combat(r2).band, 'repelled');
  assert.ok(!E.legalActions(pass(r2.state)).some(a => a.id === 'arquebus'));
});

test('Palanquin: attacks but no quiet moves; never moves in', () => {
  let s = sk([{ sq: 'c1', cls: 'K' }, { sq: 'b2', cls: 'P' }], [{ sq: 'd4', cls: 'B', leader: true, skills: ['palanquin'] }, { sq: 'a6', cls: 'P' }, { sq: 'b6', cls: 'P' }, { sq: 'c6', cls: 'P' }]);
  s = pass(s);
  const lm = E.legalMoves(s, 'd4');
  assert.ok(lm.length && lm.every(m => m.type === 'attack'));
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'b2', face: 12 });
  assert.equal(at(r.state, 'b2'), null); assert.equal(at(r.state, 'd4').cls, 'B');
});

test('Iron Club: on a kill, each enemy adjacent to his square takes 1 on d20 11+', () => {
  let s = sk([{ sq: 'c1', cls: 'K' }, { sq: 'c4', cls: 'P' }, { sq: 'b4', cls: 'R' }, { sq: 'd3', cls: 'R' }],
    [{ sq: 'c5', cls: 'R', leader: true, skills: ['ironClub'] }, { sq: 'a6', cls: 'P' }, { sq: 'b6', cls: 'P' }]);
  s = pass(s);
  const r = E.apply(s, { type: 'attack', from: 'c5', to: 'c4', face: 12, faces: [11, 3] });
  assert.equal(at(r.state, 'c4').cls, 'R');
  assert.equal(r.events.filter(e => e.t === 'roll' && e.source === 'ironClub').length, 2);
  assert.equal(at(r.state, 'd3').hp, 2); assert.equal(at(r.state, 'b4').hp, 3);   // neighbour order: lower rank first
});

// ======================================================= stratagems
const STRAT = { stratagems: ['ibukiFog', 'nanguBlessing', 'signalSmoke', 'kunitomoVolley', 'turncoat', 'peach'], tongue: 3 };
test('Ibuki Fog: for the opponent\'s next 2 turns enemies attack only adjacent squares', () => {
  let s = sk([{ sq: 'c1', cls: 'K' }, { sq: 'c3', cls: 'P' }, { sq: 'a1', cls: 'P' }], [{ sq: 'c6', cls: 'R', leader: true }, { sq: 'e5', cls: 'N' }, { sq: 'f6', cls: 'P' }], STRAT);
  let r = E.apply(s, { type: 'stratagem', id: 'ibukiFog', targets: [] });
  assert.ok(!r.state.players.p1.stratagems.includes('ibukiFog'));
  s = E.apply(r.state, { type: 'move', from: 'a1', to: 'a2' }).state;
  assert.ok(!E.legalMoves(s, 'c6').some(m => m.type === 'attack'), 'rook cannot attack c3 from range');
  assert.ok(!E.legalMoves(s, 'e5').some(m => m.type === 'attack'), 'knights never adjacent');
  s = E.apply(s, { type: 'move', from: 'f6', to: 'f5' }).state;
  s = E.apply(s, { type: 'move', from: 'a2', to: 'a3' }).state;
  assert.ok(!E.legalMoves(s, 'c6').some(m => m.type === 'attack'), 'second opponent turn');
  s = E.apply(s, { type: 'move', from: 'f5', to: 'f4' }).state;
  assert.equal(s.effects.length, 0);
  s = E.apply(s, { type: 'move', from: 'a3', to: 'a4' }).state;
  assert.ok(E.legalMoves(s, 'c6').some(m => m.type === 'attack' && m.to === 'c3'));
});

test('Nangū Blessing: heal all your pieces fully', () => {
  const s = sk([{ sq: 'c1', cls: 'K', hp: 1, armour: false }, { sq: 'd2', cls: 'R', hp: 1 }], [{ sq: 'c6', cls: 'R', leader: true }], STRAT);
  const r = E.apply(s, { type: 'stratagem', id: 'nanguBlessing', targets: [] });
  assert.equal(at(r.state, 'c1').hp, 3); assert.equal(at(r.state, 'd2').hp, 3); assert.equal(at(r.state, 'c1').armour, false);
});

test('Maruyama Signal Smoke: two moves with one piece, at most one attack', () => {
  const s = sk([{ sq: 'c1', cls: 'K' }, { sq: 'b2', cls: 'R' }], [{ sq: 'b5', cls: 'P' }, { sq: 'f6', cls: 'R', leader: true }, { sq: 'f5', cls: 'P' }], STRAT);
  let r = E.apply(s, { type: 'stratagem', id: 'signalSmoke', targets: [] });
  r = E.apply(r.state, { type: 'move', from: 'b2', to: 'b3' });
  assert.equal(r.state.turn, 'p1'); assert.equal(r.state.pending.kind, 'smoke');
  assert.ok(E.legalActions(r.state).every(a => a.type === 'pass' || a.from === 'b3'));
  r = E.apply(r.state, { type: 'attack', from: 'b3', to: 'b5', face: 18 });
  assert.equal(r.state.turn, 'p2');
  // attack first: the second move may not attack
  let t = E.apply(s, { type: 'stratagem', id: 'signalSmoke', targets: [] }).state;
  t = E.apply(t, { type: 'attack', from: 'b2', to: 'b5', face: 3 }).state;
  assert.equal(t.pending.attacked, true);
  assert.ok(!E.legalActions(t).some(a => a.type === 'attack'));
});

test('Kunitomo Volley: a row; up to 4 enemies nearest the hero, each d20 11+ → 1', () => {
  const p2 = [{ sq: 'a5', cls: 'R' }, { sq: 'b5', cls: 'R' }, { sq: 'c5', cls: 'R' }, { sq: 'd5', cls: 'R' }, { sq: 'f5', cls: 'R' }, { sq: 'f6', cls: 'P', leader: true }];
  const s = sk([{ sq: 'f1', cls: 'K', crewUid: 'hero' }], p2, STRAT);
  const r = E.apply(s, { type: 'stratagem', id: 'kunitomoVolley', targets: ['a5'], faces: [11, 11, 11, 11, 11] });
  const hit = ['a5', 'b5', 'c5', 'd5', 'f5'].filter(q => at(r.state, q).hp === 2);
  assert.deepEqual(hit, ['b5', 'c5', 'd5', 'f5']);
});

test('Turncoat\'s Letter: adjacent enemy pawn joins on d20 + TONGUE ≥ 14', () => {
  const s = sk([{ sq: 'c1', cls: 'K' }, { sq: 'c4', cls: 'R' }], [{ sq: 'd5', cls: 'P' }, { sq: 'f6', cls: 'R', leader: true }], STRAT);
  let r = E.apply(s, { type: 'stratagem', id: 'turncoat', targets: ['d5'], faces: [11] });
  assert.equal(at(r.state, 'd5').side, 'p1');
  r = E.apply(s, { type: 'stratagem', id: 'turncoat', targets: ['d5'], faces: [10] });
  assert.equal(at(r.state, 'd5').side, 'p2');
});

test('Peach of Momokubari: the next attack rolls 2 d20 and keeps the higher, once', () => {
  const s = sk([{ sq: 'c1', cls: 'K' }, { sq: 'c4', cls: 'R' }], [{ sq: 'c5', cls: 'R' }, { sq: 'f6', cls: 'R', leader: true }, { sq: 'f5', cls: 'P' }], STRAT);
  let r = E.apply(s, { type: 'stratagem', id: 'peach', targets: [] });
  assert.equal(E.odds(r.state, 'c4', 'c5').advantage, true);
  r = E.apply(r.state, { type: 'attack', from: 'c4', to: 'c5', face: 2, face2: 16 });
  assert.equal(combat(r).band, 'hit');
  assert.equal(r.state.effects.length, 0);
  assert.equal(E.odds(r.state, 'c4', 'c5').advantage, false);
});

// ======================================================= contract C5 and decks
test('starter decks average 2.125; pools 15 each', () => {
  assert.equal(D.deckAverage(D.ARMIES.tokugawa.starter), 2.125);
  assert.equal(D.deckAverage(D.ARMIES.maurya.starter), 2.125);
  assert.equal(D.pool('tokugawa').length, 15); assert.equal(D.pool('maurya').length, 15);
  Object.keys(FX.CARD_FX).forEach(id => assert.ok(D.card(id), id));
  D.CARDS.forEach(c => assert.ok(FX.CARD_FX[c.id], 'fx for ' + c.id));
});

test('C5: ≤1 direct damage per target, ≤4 enemy pieces, never kills an armoured King (random positions)', () => {
  const rnd = BC.rng.mulberry32(99);
  let plays = 0;
  for (let g = 0; g < 160; g++) {
    const armies = g % 2 ? MR : TK;
    let s = E.newMatch({ board: 'sekigahara8', tier: 3, seed: g % 3 ? 1000 + g : 5000 + g, armies });   // V3: 8×8 only (was dhauli6 every 3rd game)
    for (let k = 0; k < 6 + (g % 20) && !s.over; k++) {
      const a = E.legalActions(s, { cards: false, strikes: false, fate: false });
      s = E.apply(s, a[Math.floor(rnd() * a.length)]).state;
    }
    if (s.over) continue;
    const side = s.turn, army = s.players[side].army;
    const pool = D.pool(army).filter(id => D.card(id).type !== 'strike');
    for (const id of pool) {
      const st = E.setHand(s, side, [id], 6);
      for (const t of FX.CARD_FX[id].targets(st, side)) {
        const faces = [20, 20, 20, 20, 20];
        const r = E.apply(st, { type: 'card', id, targets: t, faces });
        plays++;
        const dmg = {};
        r.events.filter(e => e.t === 'damage').forEach(e => { if (e.side !== side) dmg[e.id] = (dmg[e.id] || 0) + e.amount; });
        Object.values(dmg).forEach(v => assert.ok(v <= 1, id + ' dealt ' + v));
        const touched = new Set(r.events.filter(e => (e.t === 'damage' || e.t === 'push' || e.t === 'status') && e.id && st.board.some(p => p && p.id === e.id && p.side !== side)).map(e => e.id));
        assert.ok(touched.size <= 4, id + ' touched ' + touched.size);
        st.board.forEach(p => { if (p && p.cls === 'K' && p.armour) assert.ok(r.state.board.some(q => q && q.id === p.id), id + ' killed an armoured King'); });
      }
    }
  }
  assert.ok(plays > 200, 'enough card plays: ' + plays);
});

test('C5: only Kali Kill converts a Hit into destruction; no Strike kills an armoured King', () => {
  for (const c of D.CARDS.filter(x => x.type === 'strike')) {
    const armies = c.army === 'tokugawa' ? TK : MR;
    const cls = c.target.attackerCls ? c.target.attackerCls[0] : 'P';
    const from = { P: 'd4', N: 'd3', B: 'd4', R: 'e4', Q: 'd4', K: 'd4' }[cls];
    let s = hand(mk([{ sq: from, cls }], [{ sq: 'e5', cls: 'R' }], armies), [c.id]);
    let r = attack(s, from, 'e5', 'hit', { strike: c.id });
    const dead = combat(r).killedDef;
    if (cls === 'P' || cls === 'B') assert.equal(dead, c.id === 'kaliKill', c.id);
    s = hand(mk([{ sq: from, cls }], [{ sq: 'e5', cls: 'K' }], armies), [c.id]);
    for (const band of ['hit', 'cut', 'clash']) {
      r = attack(s, from, 'e5', band, { strike: c.id });
      assert.ok(r.state.board.some(p => p && p.cls === 'K' && p.side === 'p2' && p.hp >= 1), c.id + ' ' + band + ' killed an armoured King');
    }
  }
});

test('AI scores: every non-strike card, commander and stratagem returns {value, targets} quickly', () => {
  const s = E.newMatch({ board: 'sekigahara8', tier: 3, seed: 3 });
  const t0 = process.hrtime.bigint();
  let n = 0;
  for (const id of Object.keys(FX.CARD_FX)) {
    const f = FX.CARD_FX[id];
    if (!f.aiScore) { assert.equal(D.card(id).type, 'strike', id + ' needs aiScore'); continue; }
    const r = f.aiScore(s, D.card(id).army === 'tokugawa' ? 'p1' : 'p2');
    assert.ok(typeof r.value === 'number'); n++;
  }
  Object.values(FX.COMMANDER_FX).forEach(f => { assert.ok(typeof f.aiScore(s, 'p1').value === 'number'); n++; });
  Object.values(FX.STRAT_FX).forEach(f => { assert.ok(typeof f.aiScore(s, 'p1').value === 'number'); n++; });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(ms / n < 5, 'avg ' + (ms / n).toFixed(2) + ' ms');
});
