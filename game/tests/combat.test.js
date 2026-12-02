'use strict';
// BUILD_SPEC §12.1 tests 8–14b (forced faces)
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data;

function mk(p1, p2, cfg) {
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 2, seed: 3, setup: { p1, p2 } }, cfg || {}));
}
const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
function faceFor(s, from, to, band, opts) {
  const f = E.odds(s, from, to, opts || {}).faces[band][0];
  assert.ok(f, `no face for ${band}`);
  return f;
}
function attack(s, from, to, band, extra) {
  extra = extra || {};
  return E.apply(s, Object.assign({ type: 'attack', from, to, face: faceFor(s, from, to, band, extra) }, extra));
}
const combat = r => r.events.find(e => e.t === 'combat');
function asTurn(s, side) { const t = E.clone(s); t.turn = side; return t; }
function withHand(s, side, hand) { return E.setHand(s, side, hand, 6); }

const POS = { P: 'd4', N: 'd3', B: 'd4', R: 'e4', Q: 'd4', K: 'd4' };

test('8. each band × each class: damage = STR; Clash both −1; Riposte attacker −1', () => {
  for (const cls of Object.keys(POS)) {
    const s = mk([{ sq: POS[cls], cls }], [{ sq: 'e5', cls: 'R' }]);
    const str = D.CLASSES[cls].str, hp0 = at(s, POS[cls]).hp;
    let r = attack(s, POS[cls], 'e5', 'riposte');
    assert.equal(combat(r).band, 'riposte');
    assert.equal(combat(r).dmgAtt, 1); assert.equal(combat(r).dmgDef, 0);
    r = attack(s, POS[cls], 'e5', 'repelled');
    assert.equal(combat(r).dmgAtt, 0); assert.equal(combat(r).dmgDef, 0);
    assert.equal(at(r.state, POS[cls]).hp, hp0);
    r = attack(s, POS[cls], 'e5', 'clash');
    assert.equal(combat(r).dmgAtt, 1); assert.equal(combat(r).dmgDef, 1);
    r = attack(s, POS[cls], 'e5', 'hit');
    assert.equal(combat(r).dmgDef, str, cls + ' hit = STR');
    assert.equal(at(r.state, 'e5').hp, 3 - str);
    r = attack(s, POS[cls], 'e5', 'cut');
    assert.equal(combat(r).killedDef, true, cls + ' cut slays a non-King');
    assert.equal(at(r.state, 'e5').side, 'p1', 'attacker moves in');
  }
});

test('8b. a Clash between two 1♥ pawns removes both; both sides +1 Spirit and capture WP', () => {
  const s = mk([{ sq: 'd4', cls: 'P' }, { sq: 'h1', cls: 'K' }], [{ sq: 'e5', cls: 'P' }, { sq: 'h8', cls: 'K' }]);
  const r = attack(s, 'd4', 'e5', 'clash');
  assert.equal(at(r.state, 'd4'), null);
  assert.equal(at(r.state, 'e5'), null);
  const v = r.events.filter(e => e.t === 'spirit' && e.reason === 'vengeance');
  assert.deepEqual(v.map(e => e.side).sort(), ['p1', 'p2']);
  v.forEach(e => assert.equal(e.delta, 1));
  assert.equal(r.state.players.p1.wp, 1);
  assert.equal(r.state.players.p2.wp, 1);
  assert.ok(!r.events.some(e => e.t === 'star'), 'no star when both die');
});

test('9. Royal Armour: Queen Cut vs armoured King → 1♥ and cracked; healing never restores it', () => {
  let s = mk([{ sq: 'd4', cls: 'Q' }, { sq: 'h1', cls: 'K' }], [{ sq: 'd5', cls: 'K' }, { sq: 'a7', cls: 'P' }]);
  let r = attack(s, 'd4', 'd5', 'cut');
  assert.equal(at(r.state, 'd5').hp, 1);
  assert.equal(at(r.state, 'd5').armour, false);
  assert.ok(r.events.some(e => e.t === 'armourCrack' && e.sq === 'd5'));
  assert.equal(r.state.over, null);
  s = withHand(r.state, 'p2', ['gurusBlessing']);
  r = E.apply(s, { type: 'card', id: 'gurusBlessing', targets: ['d5'] });
  assert.equal(at(r.state, 'd5').hp, 3);
  assert.equal(at(r.state, 'd5').armour, false);
  r = E.apply(r.state, { type: 'move', from: 'a7', to: 'a6' });
  r = attack(r.state, 'd4', 'd5', 'cut');
  assert.equal(at(r.state, 'd5').side, 'p1');
  assert.deepEqual(E.isOver(r.state), { winner: 'p1', reason: 'regicide' });
});

test('10. Stars: kill +1, cap 3, Legend at 3; pawn first kill → Field Name', () => {
  let s = mk([{ sq: 'd4', cls: 'Q', stars: 2 }], [{ sq: 'e5', cls: 'P' }]);
  let r = attack(s, 'd4', 'e5', 'hit');
  const q = at(r.state, 'e5');
  assert.equal(q.stars, 3);
  assert.equal(q.maxHp, 3);
  assert.equal(q.hp, 3);
  assert.ok(r.events.some(e => e.t === 'legend'));
  s = mk([{ sq: 'd4', cls: 'Q', stars: 3 }], [{ sq: 'e5', cls: 'P' }]);
  r = attack(s, 'd4', 'e5', 'hit');
  assert.equal(at(r.state, 'e5').stars, 3);
  assert.ok(!r.events.some(e => e.t === 'legend'));
  s = mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'P' }]);
  r = attack(s, 'd4', 'e5', 'hit');
  assert.equal(at(r.state, 'e5').stars, 1);
  assert.equal(at(r.state, 'e5').fieldName, D.FIELD_NAMES.tokugawa[0]);
  assert.ok(r.events.some(e => e.t === 'fieldName' && e.name === 'Yoshida Hikozaemon'));
  assert.equal(r.state.players.p1.fieldNameIdx, 1);
});

test('11. Fate: melee Repelled +1, cap 2, ranged +0, spending = +3 MOD', () => {
  const s = mk([{ sq: 'd4', cls: 'R' }, { sq: 'a1', cls: 'B' }], [{ sq: 'd5', cls: 'R' }, { sq: 'c3', cls: 'P' }]);
  let r = attack(s, 'd4', 'd5', 'repelled');
  assert.equal(r.state.players.p1.fate, 1);
  let t = E.clone(s); t.players.p1.fate = 1;
  assert.equal(attack(t, 'd4', 'd5', 'repelled').state.players.p1.fate, 2);
  t = E.clone(s); t.players.p1.fate = 2;
  assert.equal(attack(t, 'd4', 'd5', 'repelled').state.players.p1.fate, 2);
  r = attack(s, 'd4', 'd5', 'riposte');
  assert.equal(r.state.players.p1.fate, 1, 'Riposte also earns Fate');
  const far = mk([{ sq: 'a1', cls: 'B' }], [{ sq: 'd4', cls: 'R' }]);
  r = attack(far, 'a1', 'd4', 'repelled');
  assert.equal(combat(r).ranged, true);
  assert.equal(r.state.players.p1.fate, 0, 'ranged Repelled earns no Fate');
  t = E.clone(s); t.players.p1.fate = 2;
  const o0 = E.odds(t, 'd4', 'd5'), o1 = E.odds(t, 'd4', 'd5', { fate: true });
  assert.equal(o1.mod, o0.mod + 3);
  r = E.apply(t, { type: 'attack', from: 'd4', to: 'd5', fate: true, face: 10 });
  assert.equal(combat(r).mod, o0.mod + 3);
  assert.equal(r.state.players.p1.fate, 1);
  assert.ok(r.events.some(e => e.t === 'fate' && e.reason === 'spent'));
});

test('12. Promotion: quiet move, kill, both sides, both boards; keeps stars and heals', () => {
  let s = mk([{ sq: 'a7', cls: 'P', moved: true }], [{ sq: 'h8', cls: 'K' }]);
  assert.ok(E.legalMoves(s, 'a7').some(m => m.to === 'a8' && m.promo));
  let r = E.apply(s, { type: 'move', from: 'a7', to: 'a8' });
  assert.equal(at(r.state, 'a8').cls, 'Q');
  assert.equal(at(r.state, 'a8').promoted, 'Q');
  assert.ok(r.events.some(e => e.t === 'promote'));
  r = E.apply(s, { type: 'move', from: 'a7', to: 'a8', promo: 'N' });
  assert.equal(at(r.state, 'a8').cls, 'N');
  // on a kill
  s = mk([{ sq: 'b7', cls: 'P', stars: 1 }], [{ sq: 'a8', cls: 'P' }]);
  r = attack(s, 'b7', 'a8', 'hit');
  const pq = at(r.state, 'a8');
  assert.equal(pq.cls, 'Q'); assert.equal(pq.stars, 2); assert.equal(pq.hp, 2);
  // p2 promotes on rank 1
  s = asTurn(mk([{ sq: 'h8', cls: 'K' }], [{ sq: 'c2', cls: 'P' }]), 'p2');
  assert.ok(E.legalMoves(s, 'c2').some(m => m.to === 'c1' && m.promo));
  r = E.apply(s, { type: 'move', from: 'c2', to: 'c1' });
  assert.equal(at(r.state, 'c1').cls, 'Q');
  // skirmish8 (lessons / missions, V3 §2.9) both sides: promote on rank 8 / rank 1
  const sk8 = { board: 'skirmish8', mode: 'skirmish', skirmish: {} };
  s = mk([{ sq: 'b7', cls: 'P', moved: true }], [{ sq: 'e2', cls: 'P', moved: true }], sk8);
  assert.ok(E.legalMoves(s, 'b7').some(m => m.to === 'b8' && m.promo));
  assert.ok(!E.legalMoves(mk([{ sq: 'b5', cls: 'P', moved: true }], [], sk8), 'b5').some(m => m.promo));
  r = E.apply(s, { type: 'move', from: 'b7', to: 'b8' });
  assert.equal(at(r.state, 'b8').cls, 'Q');
  assert.ok(E.legalMoves(r.state, 'e2').some(m => m.to === 'e1' && m.promo));
  // a Legend pawn at 1♥ promotes to a full Queen with its Legend heart
  s = mk([{ sq: 'a7', cls: 'P', stars: 3, hp: 1, moved: true }], [{ sq: 'h8', cls: 'K' }]);
  assert.equal(at(s, 'a7').maxHp, 2);
  r = E.apply(s, { type: 'move', from: 'a7', to: 'a8' });
  assert.deepEqual([at(r.state, 'a8').hp, at(r.state, 'a8').maxHp, at(r.state, 'a8').stars], [3, 3, 3]);
});

test('13. Castling rules; the Rook never offers a castle', () => {
  const base = [{ sq: 'e1', cls: 'K' }, { sq: 'h1', cls: 'R' }, { sq: 'a1', cls: 'R' }];
  const p2 = [{ sq: 'e8', cls: 'K' }];
  let s = mk(base, p2);
  const km = E.legalMoves(s, 'e1');
  assert.ok(km.some(m => m.to === 'g1' && m.type === 'castle'));
  assert.ok(km.some(m => m.to === 'c1' && m.type === 'castle'));
  assert.ok(!E.legalMoves(s, 'h1').some(m => m.type === 'castle'));
  assert.ok(!E.legalMoves(s, 'a1').some(m => m.type === 'castle'));
  const r = E.apply(s, { type: 'move', from: 'e1', to: 'g1' });
  assert.equal(at(r.state, 'g1').cls, 'K'); assert.equal(at(r.state, 'f1').cls, 'R'); assert.equal(at(r.state, 'h1'), null);
  assert.ok(r.events.some(e => e.t === 'castle'));
  s = mk([{ sq: 'e1', cls: 'K', moved: true }, { sq: 'h1', cls: 'R' }], p2);
  assert.ok(!E.legalMoves(s, 'e1').some(m => m.type === 'castle'));
  s = mk([{ sq: 'e1', cls: 'K' }, { sq: 'h1', cls: 'R', moved: true }, { sq: 'a1', cls: 'R' }], p2);
  assert.deepEqual(E.legalMoves(s, 'e1').filter(m => m.type === 'castle').map(m => m.to), ['c1']);
  s = mk([{ sq: 'e1', cls: 'K' }, { sq: 'h1', cls: 'R' }, { sq: 'f1', cls: 'B' }], p2);
  assert.ok(!E.legalMoves(s, 'e1').some(m => m.type === 'castle'));
  s = mk([{ sq: 'e1', cls: 'K' }, { sq: 'a1', cls: 'R' }, { sq: 'b1', cls: 'N' }], p2);
  assert.ok(!E.legalMoves(s, 'e1').some(m => m.type === 'castle'));
  assert.throws(() => E.apply(s, { type: 'move', from: 'e1', to: 'c1' }));
  // no castling on skirmish8 (castling:false)
  s = mk([{ sq: 'e1', cls: 'K' }, { sq: 'h1', cls: 'R' }], [{ sq: 'e8', cls: 'K' }], { board: 'skirmish8', mode: 'skirmish', skirmish: {} });
  assert.ok(!E.legalMoves(s, 'e1').some(m => m.type === 'castle'));
});

test('14. Push: off-board / into a piece → 1 damage; armoured King into a wall keeps ≥1♥', () => {
  // Kōan Gale toward the home rank: off the board
  let s = withHand(mk([{ sq: 'c6', cls: 'R' }], [{ sq: 'c8', cls: 'R' }, { sq: 'h8', cls: 'K' }]), 'p1', ['koanGale']);
  let r = E.apply(s, { type: 'card', id: 'koanGale', targets: ['c8'] });
  assert.ok(r.events.some(e => e.t === 'push' && e.blocked));
  assert.equal(at(r.state, 'c8').hp, 2);
  // into a piece
  s = withHand(mk([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'N' }, { sq: 'd7', cls: 'P' }]), 'p1', ['koanGale']);
  r = E.apply(s, { type: 'card', id: 'koanGale', targets: ['d6'] });
  assert.equal(at(r.state, 'd6').hp, 1);
  assert.equal(at(r.state, 'd7').hp, 1);
  // free push moves 2 squares
  s = withHand(mk([{ sq: 'd2', cls: 'R' }], [{ sq: 'd4', cls: 'N' }]), 'p1', ['koanGale']);
  r = E.apply(s, { type: 'card', id: 'koanGale', targets: ['d4'] });
  assert.equal(at(r.state, 'd6').cls, 'N'); assert.equal(at(r.state, 'd6').hp, 2);
  // Tsunami Blow pushes an armoured King into the corner wall
  s = withHand(mk([{ sq: 'g1', cls: 'R' }], [{ sq: 'g7', cls: 'P' }, { sq: 'h8', cls: 'K' }]), 'p1', ['tsunamiBlow']);
  r = attack(s, 'g1', 'g7', 'hit', { strike: 'tsunamiBlow' });
  const k = at(r.state, 'h8');
  assert.equal(k.hp, 2); assert.equal(k.armour, false);
  assert.ok(r.events.some(e => e.t === 'armourCrack'));
  s = withHand(mk([{ sq: 'g1', cls: 'R' }], [{ sq: 'g7', cls: 'P' }, { sq: 'h8', cls: 'K', hp: 1, armour: true }]), 'p1', ['tsunamiBlow']);
  r = attack(s, 'g1', 'g7', 'hit', { strike: 'tsunamiBlow' });
  assert.equal(at(r.state, 'h8').hp, 1, 'an armoured King never drops below 1♥');
  assert.equal(r.state.over, null);
});

test('14a. Non-blow deaths: WP (+★) to the other side, no star, Vengeance to the owner', () => {
  function checkDeath(r, victimSide, wp) {
    const d = r.events.find(e => e.t === 'death');
    assert.ok(d, 'a death');
    assert.equal(d.by, victimSide === 'p1' ? 'p2' : 'p1');
    assert.equal(r.state.players[d.by].wp, wp);
    assert.ok(!r.events.some(e => e.t === 'star'), 'no star for a non-blow death');
    assert.ok(r.events.some(e => e.t === 'spirit' && e.reason === 'vengeance' && e.side === victimSide));
  }
  // Arrow Storm
  let s = withHand(mk([{ sq: 'c1', cls: 'B' }], [{ sq: 'd3', cls: 'P', stars: 1 }]), 'p1', ['arrowStorm']);
  checkDeath(E.apply(s, { type: 'card', id: 'arrowStorm', targets: ['d3'], faces: [15] }), 'p2', 2);
  // Teppō Volley
  s = withHand(mk([{ sq: 'c3', cls: 'P' }], [{ sq: 'd4', cls: 'P' }]), 'p1', ['teppoVolley']);
  checkDeath(E.apply(s, { type: 'card', id: 'teppoVolley', targets: ['d4'], faces: [10] }), 'p2', 1);
  // blocked push
  s = withHand(mk([{ sq: 'd5', cls: 'R' }], [{ sq: 'd7', cls: 'P' }, { sq: 'd8', cls: 'R' }]), 'p1', ['koanGale']);
  checkDeath(E.apply(s, { type: 'card', id: 'koanGale', targets: ['d7'] }), 'p2', 1);
  // Elephant Stampede splash (the knight's own kill earns a star; the splash death does not)
  s = withHand(mk([{ sq: 'd3', cls: 'N' }], [{ sq: 'e5', cls: 'P' }, { sq: 'f5', cls: 'P', stars: 2 }], { armies: { p1: 'maurya', p2: 'tokugawa' } }), 'p1', ['elephantStampede']);
  let r = attack(s, 'd3', 'e5', 'hit', { strike: 'elephantStampede', strikeTargets: ['f5'] });
  const deaths = r.events.filter(e => e.t === 'death');
  assert.equal(deaths.length, 2);
  assert.equal(deaths[1].source, 'elephantStampede');
  assert.equal(r.state.players.p1.wp, 1 + 3);
  assert.equal(r.events.filter(e => e.t === 'star').length, 1);
  assert.equal(at(r.state, 'e5').stars, 1);
  // Chaṇḍāśoka's self-wound kills the attacker: the defender's side takes the WP
  s = withHand(mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'R' }], { armies: { p1: 'maurya', p2: 'tokugawa' } }), 'p1', ['chandashokaRage']);
  r = attack(s, 'd4', 'e5', 'hit', { strike: 'chandashokaRage' });
  assert.equal(at(r.state, 'e5').hp, 2);
  assert.equal(at(r.state, 'd4'), null);
  assert.equal(r.state.players.p2.wp, 1);
  assert.equal(at(r.state, 'e5').stars, 0);
  assert.ok(r.events.some(e => e.t === 'spirit' && e.reason === 'vengeance' && e.side === 'p1'));
});

test('14b. Cut counts as a Hit: Samurai Hit Cut vs cracked King = 5; Stampede fires on a Cut', () => {
  let s = withHand(mk([{ sq: 'd4', cls: 'Q' }], [{ sq: 'd5', cls: 'K', armour: false }]), 'p1', ['samuraiHit']);
  let r = attack(s, 'd4', 'd5', 'cut', { strike: 'samuraiHit' });
  assert.equal(combat(r).dmgRolled, 5);
  assert.deepEqual(E.isOver(r.state), { winner: 'p1', reason: 'regicide' });
  s = withHand(mk([{ sq: 'd3', cls: 'N' }], [{ sq: 'e5', cls: 'R' }, { sq: 'f5', cls: 'P' }, { sq: 'e6', cls: 'P' }], { armies: { p1: 'maurya', p2: 'tokugawa' } }), 'p1', ['elephantStampede']);
  r = attack(s, 'd3', 'e5', 'cut', { strike: 'elephantStampede' });
  assert.equal(at(r.state, 'f5'), null);
  assert.equal(at(r.state, 'e6'), null);
});
