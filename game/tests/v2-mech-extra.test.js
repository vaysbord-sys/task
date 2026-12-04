/* v2-mech-extra.test.js — V2 (docs/V2-mechanics.md §3, §7): promotion keeps growth; the super-row API for the UI
 * (skillsFor rows, {super:true} plumbing, legalActions skills2) and the bilingual labels. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data;

const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
function m2(p1, p2) {
  if (!p1.some(e => e.cls === 'K')) p1 = p1.concat([{ sq: 'a1', cls: 'K' }]);
  if (!p2.some(e => e.cls === 'K')) p2 = p2.concat([{ sq: 'h8', cls: 'K' }]);
  return E.newMatch({ board: 'sekigahara8', tier: 'v4', mech: 'v2', seed: 41, clock: { ms: D.MATCH_MS }, setup: { p1, p2 } });
}
const noLatin = t => assert.equal(/[A-Za-z]/.test(t), false, 'Latin in RU: ' + t);

test('V2 extra 1: promotion keeps XP, rank, pips and the name (§3)', () => {
  const s = m2([{ sq: 'e7', cls: 'P', xp: 3, pips: 1, fieldName: 'Hero' }], [{ sq: 'f8', cls: 'N' }]);
  assert.equal(at(s, 'e7').rank, 2);          // tuned curve (data COMBAT_V2.rankXp): 1, 2, 4, 6, 9 …
  const r = E.apply(s, { type: 'attack', from: 'e7', to: 'f8', faces: [20, 1] });
  const q = at(r.state, 'f8');
  assert.equal(q.cls, 'Q'); assert.equal(q.id, 'p1-e7');
  assert.equal(q.xp, 6, 'pawn kills knight: +3 XP');
  assert.equal(q.rank, 4); assert.equal(q.fame, true);
  assert.equal(q.pips, 1); assert.equal(q.fieldName, 'Hero');
  assert.equal(q.maxHp, 3); assert.equal(q.hp, 3);
});

test('V2 extra 2: skillsFor = the super row (plain + class skill, EN/RU name and desc, available flag); {super:true} spends it', () => {
  const s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R' }]);
  const rows = E.skillsFor(s, 'd4', 'd6');
  assert.deepEqual(rows.map(r => r.slot), ['plain', 'skill']);
  const sk = rows[1];
  assert.equal(sk.id, 'ram'); assert.equal(sk.available, true); assert.equal(sk.cost, 0);
  assert.ok(sk.name.en && sk.name.ru && sk.desc.en && sk.desc.ru);
  noLatin(sk.name.ru); noLatin(sk.desc.ru);
  assert.ok(sk.odds.eDmg > rows[0].odds.eDmg, 'Ram doubles the expected damage');
  assert.deepEqual(sk.action, { skill2: 'ram', super: false, special: false });
  // the legacy super-row flag maps onto the class skill in V2
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', super: true, faces: [10, 10] });
  assert.ok(r.events.some(e => e.t === 'skill2' && e.id === 'ram'));
  assert.equal(r.state.players.p1.sk2.R, true);
  const c = r.events.find(e => e.t === 'combat');
  assert.equal(c.band, 'graze'); assert.equal(c.dmgDef, 2, 'graze 1 × 2');
  // spent: unavailable, refused by the resolver, gone from legalActions
  const s2 = Object.assign(E.clone(r.state), { turn: 'p1' });
  const rows2 = E.skillsFor(s2, 'd4', 'd6');
  assert.equal(rows2[1].available, false); assert.equal(rows2[1].why, 'used');
  assert.throws(() => E.apply(s2, { type: 'attack', from: 'd4', to: 'd6', skill2: 'ram' }), /class skill not available/);
  assert.ok(!E.legalActions(s2, { skills2: true }).some(a => a.skill2));
  assert.ok(E.legalActions(s, { skills2: true }).some(a => a.skill2 === 'ram' && a.from === 'd4' && a.to === 'd6'));
});

test('V2 extra 3: E.mech, rankXp, no elixir special/super in V2; labels for every V2 line and skill in EN and RU', () => {
  const s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'R' }]);
  assert.equal(E.mech(s), 'v2');
  assert.equal(E.mech(E.newMatch({ tier: 'v4', seed: 1 })), 'v1');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(E.rankXp), [1, 2, 4, 6, 9, 12, 16]);   // V2 §10 tuned curve
  assert.equal(E.canSpecial(s, 'p1'), false);
  assert.throws(() => E.apply(s, { type: 'attack', from: 'd4', to: 'd6', special: true }), /elixir/);
  Object.keys(D.LINES_V2).forEach(k => { assert.ok(D.LINES_V2[k].en); noLatin(D.LINES_V2[k].ru); });
  Object.keys(D.SKILLS_V2).forEach(k => { const x = D.SKILLS_V2[k]; noLatin(x.name.ru); noLatin(x.desc.ru); });
  // every attack / defence line kind the V2 context can emit has a label (or is a shared V4 kind)
  const o = E.odds(s, 'd4', 'd6');
  o.atk.lines.concat(o.def.lines).forEach(l => assert.ok(D.LINES_V2[l.kind] || ['atk', 'support', 'power', 'grd', 'terrain', 'level', 'spell', 'skill', 'fort'].indexOf(l.kind) >= 0, l.kind));
});
