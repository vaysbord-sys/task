'use strict';
/* V8 «Сокровища» / Treasure — owner V10 set6 «Аркебузир-гибрид»: the arquebusier (grenadier) is a HYBRID — it SHOOTS at a medium
   range (shorter than an archer) and FIGHTS in melee (a foe already in close contact is struck even mid-reload). These tests pin
   the hybrid: the weapon range, the shoot plan at medium range, the melee priority in contact, and that it does not out-range an
   archer. */
const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const { TR, X, fresh, only } = require('./v8-treasure-helpers.js');

function held(seed) { const rs = fresh(seed == null ? 5 : seed, { rt: true, hold: ['p1'] }); rs.phase = 'live'; rs.auto = true; return rs; }
const act = (rs, id) => (TR.autoPlan(rs, 'p1') || []).find(a => a.id === id);
const gren = rs => rs.units.find(u => u.side === 'p1' && u.type === 'grenadier' && u.x != null);
const arch = rs => rs.units.find(u => u.side === 'p1' && u.type === 'archer' && u.x != null);
const foeFoot = rs => rs.units.find(u => u.side === 'p2' && u.type === 'foot' && u.x != null);

test('arquebusier 1: a medium range — shorter than an archer, longer than melee contact', () => {
  assert.ok(X.GRENADIER, 'the grenadier weapon knob exists');
  assert.ok(X.GRENADIER.range < X.ARCHER.range, 'shorter than an archer: ' + X.GRENADIER.range + ' < ' + X.ARCHER.range);
  assert.ok(X.GRENADIER.range > X.CONTACT * 1.5, 'well beyond melee contact: ' + X.GRENADIER.range + ' > ' + X.CONTACT);
});

test('arquebusier 2: SHOOTS a foe at medium range (beyond melee contact, within its weapon range)', () => {
  const rs = held(5);
  const g = gren(rs), foe = foeFoot(rs);
  only(rs, [g.id, foe.id]);
  foe.x = g.x; foe.y = g.y + Math.round(X.GRENADIER.range * 0.6);   // medium range, clear of melee contact
  const a = act(rs, g.id);
  assert.equal(a && a.kind, 'shoot', 'fires at medium range: ' + JSON.stringify(a));
  assert.equal(a.target, foe.id);
  assert.ok(TR.autoShot(rs, g.id), 'autoShot finds the medium-range foe');
});

test('arquebusier 3: FIGHTS in melee — a foe in close contact is struck, not shot (hybrid, mid-reload)', () => {
  const rs = held(5);
  const g = gren(rs), foe = foeFoot(rs);
  only(rs, [g.id, foe.id]);
  foe.x = g.x; foe.y = g.y + Math.round(X.CONTACT * 0.6);           // in melee contact
  const a = act(rs, g.id);
  assert.equal(a && a.kind, 'fight', 'strikes a foe in contact: ' + JSON.stringify(a));
  assert.equal(a.target, foe.id);
});

test('arquebusier 4: does NOT out-range an archer — a foe past its range is not shot, but an archer there would fire', () => {
  const rs = held(5);
  const g = gren(rs), a2 = arch(rs), foe = foeFoot(rs);
  only(rs, [g.id, a2.id, foe.id]);
  const far = Math.round((X.GRENADIER.range + X.ARCHER.range) / 2);  // between the two ranges
  foe.x = g.x; foe.y = g.y + far;
  assert.ok(!TR.autoShot(rs, g.id), 'the arquebusier cannot reach a foe past its range (' + far + ' > ' + X.GRENADIER.range + ')');
  a2.x = g.x; a2.y = g.y;                                            // an archer at the same spot
  assert.ok(TR.autoShot(rs, a2.id), 'an archer at the same spot DOES reach that foe (' + far + ' ≤ ' + X.ARCHER.range + ')');
});
