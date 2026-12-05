/* V3 "Brawl" round 4 (owner 2026-12-04): one-tap random spells (wound only, never the King / Queen), no Earthquake / Downpour,
 * a wounded piece sits out its side's next turn (the King exempt), the 4:00 match, delicate side marks, badges inside squares
 * (docs/V3-mechanics.md §1, §7, §8, §9b, §11). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
global.BC = BC;
Object.assign(BC, require('../js/data-v3.js'));
const U3 = require('../js/ui-m3.js').m3ui;
const { E, CM, mk, at, phase, facesFor, K1, K2 } = require('./m3-helpers.js');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const LATIN = /[A-Za-z]/;

test('m3 r4 1: a wounded piece cannot act on its side\'s next turn (💫); it acts again the turn after', () => {
  let s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [K2, { sq: 'd6', cls: 'R' }, { sq: 'b6', cls: 'N' }] }), 'brawl');
  s = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', faces: facesFor(-7) }).state;     // a graze: d6 → 1 HP
  assert.equal(at(s, 'd6').hp, 1);
  assert.ok(E.m3.statusOf(s, 'd6').daze && E.m3.statusOf(s, 'd6').dazeNow);
  assert.ok(!E.legalActions(s).some(a => a.from === 'd6'), 'no move, attack, Theft or Recruit');
  assert.throws(() => E.apply(s, { type: 'move', from: 'd6', to: 'd8' }));
  assert.ok(E.legalActions(s).some(a => a.from === 'b6'), 'the others still play');
  s = E.apply(s, { type: 'move', from: 'b6', to: 'c8' }).state;
  assert.ok(!E.m3.statusOf(s, 'd6').daze, 'the daze ends with that turn');
  s = E.apply(s, { type: 'move', from: 'a1', to: 'a2' }).state;
  assert.ok(E.legalActions(s).some(a => a.from === 'd6' && a.type === 'move'));
});

test('m3 r4 2: a backfire wounds the attacker on its own turn — it sits out its NEXT own turn; the King is exempt', () => {
  let s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }, { sq: 'h2', cls: 'P' }], p2: [K2, { sq: 'd6', cls: 'R' }] }), 'brawl');
  s = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', faces: [1, 20] }).state;          // a backfire on the rook
  assert.equal(at(s, 'd4').hp, 1);
  s = E.apply(s, { type: 'move', from: 'h8', to: 'g8' }).state;
  assert.ok(!E.legalActions(s).some(a => a.from === 'd4'), 'sits out p1\'s next turn');
  // the King: wounded, still moves
  let k = phase(mk({ p1: [{ sq: 'd4', cls: 'K' }, { sq: 'a2', cls: 'P' }], p2: [{ sq: 'h8', cls: 'K' }, { sq: 'd6', cls: 'R' }] }), 'brawl');
  k.turn = 'p2';
  k = E.apply(k, { type: 'attack', from: 'd6', to: 'd4', faces: facesFor(-7) }).state;
  assert.equal(at(k, 'd4').hp, 1);
  assert.ok(!E.m3.statusOf(k, 'd4').daze);
  assert.ok(E.legalActions(k).some(a => a.from === 'd4' && a.type === 'move'), 'the King still moves after a wound');
});

test('m3 r4 3: one tap — the spell lands on a seeded random 3×3 holding an eligible enemy; same seed, same zone', () => {
  const setup = { p1: [K1, { sq: 'b2', cls: 'P' }], p2: [K2, { sq: 'b6', cls: 'N' }, { sq: 'g5', cls: 'B' }, { sq: 'd7', cls: 'R' }] };
  const zones = {};
  for (let seed = 1; seed <= 24; seed++) {
    const s = phase(mk(setup, { seed, armies: { p1: 'maurya', p2: 'china' } }), 'brawl');
    s.players.p1.m3.spell = 1;
    const ev = E.apply(s, { type: 'spell' }).events.find(e => e.t === 'm3spell');
    assert.ok(ev.hits.length >= 1, 'an enemy is always inside');
    const again = E.apply(s, { type: 'spell' }).events.find(e => e.t === 'm3spell');
    assert.equal(again.at, ev.at, 'deterministic for a seed (replays)');
    zones[ev.at] = 1;
  }
  assert.ok(Object.keys(zones).length >= 4, 'unpredictable across matches: ' + Object.keys(zones).join(' '));
});

test('m3 r4 4: spells never kill — every spell on a board of 1-HP pieces leaves them all alive', () => {
  ['tokugawa', 'maurya', 'china', 'mongols'].forEach(army => {
    const s = phase(mk({ p1: [K1, { sq: 'b2', cls: 'P' }], p2: [K2, { sq: 'd7', cls: 'N', hp: 1 }, { sq: 'd8', cls: 'R', hp: 1 }, { sq: 'e7', cls: 'B', hp: 1 }, { sq: 'c8', cls: 'Q' }, { sq: 'e8', cls: 'P' }] }), 'brawl');
    s.players.p1.army = army; s.players.p1.m3.spell = 1;
    const r = E.apply(s, { type: 'spell', at: 'd7', faces: [20, 20, 20, 20, 20, 20] });
    assert.ok(!r.events.some(e => e.t === 'death'), army + ': nobody dies');
    assert.equal(at(r.state, 'c8').hp, 2, army + ': the Queen is never wounded');
  });
});

test('m3 r4 5: the 4:00 match, the AI casts without aiming, the UI casts on one tap and shows a picture banner', () => {
  assert.equal(CM.SCHED.ms, 240000); assert.equal(CM.MATCH_PLY, 160);
  const m3 = rd('js/ui-m3.js');
  const tap = m3.slice(m3.indexOf('function tapSpell()'), m3.indexOf('function snapCenter'));
  assert.match(tap, /M\(\)\.act\(\{ type: 'spell' \}\)/);
  assert.ok(tap.indexOf('enterMode') < 0, 'no aim mode');
  assert.match(m3, /'data-testid': 'spell-banner'/);
  assert.match(rd('js/ai.js'), /return \{ action: \{ type: 'spell' \}, score: avg \}/);
});

test('m3 r4 6: badges — at most 2 inside the square (status, then "+N"); 💫 for the daze on the piece and the card', () => {
  const p = { cls: 'R', hp: 1, maxHp: 2, m3: { rank: 3, st: { stun: false, bound: false, curse: false }, robbed: true, promoted: false } };
  const kinds = U3.badgeKinds(p, { daze: true }, 2);
  assert.equal(kinds[0][0], 'daze');
  assert.equal(U3.ST_ORDER[0], 'daze');
  const css = rd('css/m3.css');
  assert.match(css, /\.match\.m3 \.u-v2\{ top:auto; bottom:1px;[^}]*overflow:hidden; \}/, "round 7: the row sits at the feet");
  assert.match(m3src(), /if \(max && kinds\.length > 2\) kinds = kinds\.slice\(0, 1\)\.concat\(\[\['more', kinds\.length - 1\]\]\);/);
  assert.match(rd('js/ui-hud.js'), /'data-testid': 'cc-daze'/);
  const ru = BC.i18n.DICT.ru;
  ['m3.st.daze', 'm3.spell.random'].forEach(k => { assert.ok(ru[k] && !LATIN.test(ru[k]), k); assert.ok(BC.i18n.DICT.en[k], k); });
});
function m3src() { return rd('js/ui-m3.js'); }
