'use strict';
/* V8 «Сокровища» / Treasure — owner V10 set6 «бойцы всегда идут вперёд + авто-атака в рамках близкого марша»: the deployed PLAYER
   (held) army ALWAYS pushes forward and auto-engages any foe within a close march (engageReach); a tap / swipe order still
   overrides it. The enemy (the non-held side) is unchanged — these tests only pin the held side. */
const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const { TR, X, fresh, only } = require('./v8-treasure-helpers.js');

function held(seed) { const rs = fresh(seed == null ? 5 : seed, { rt: true, hold: ['p1'] }); rs.phase = 'live'; rs.auto = true; return rs; }
const act = (rs, id) => (TR.autoPlan(rs, 'p1') || []).find(a => a.id === id);
// the close-march auto-engage reach the engine uses for a held unit (engageReach): previewMs of travel × AUTO.engageK + CONTACT
const reachOf = u => (X.SPEED[u.type] || 0) * X.TIME.previewMs / 1000 * (X.AUTO.engageK != null ? X.AUTO.engageK : 1) + X.CONTACT + (X.AUTO.aggro || 0);

test('advance 1: a held player melee unit with no foe near still pushes FORWARD (march / rally), not an idle hold', () => {
  const rs = held(5);
  const foot = rs.units.find(u => u.side === 'p1' && u.type === 'foot' && u.x != null);
  only(rs, [foot.id]);                                   // clear every foe: nothing to fight, so it must advance on its own
  const a = act(rs, foot.id);
  assert.ok(a && (a.kind === 'march' || a.kind === 'rally' || a.kind === 'wait'), 'held foot advances by itself: ' + JSON.stringify(a));
  if (a.to) assert.ok(a.to.y > foot.y - 1e-9, 'it moves forward (y grows toward the centre), not back: ' + JSON.stringify(a.to) + ' from y' + foot.y);
});

test('advance 2: a held player unit AUTO-ENGAGES a foe within a close march, but not one farther than engageReach', () => {
  const rs = held(5);
  const foot = rs.units.find(u => u.side === 'p1' && u.type === 'foot' && u.x != null);
  const foe = rs.units.find(u => u.side === 'p2' && u.type === 'foot' && u.x != null);
  only(rs, [foot.id, foe.id]);
  const reach = reachOf(foot);
  foe.x = foot.x; foe.y = foot.y + reach - 12;           // just inside the close march
  let a = act(rs, foot.id);
  assert.equal(a && a.kind, 'fight', 'engages a foe within a close march: ' + JSON.stringify(a));
  assert.equal(a.target, foe.id);
  foe.y = foot.y + reach + 150;                          // well beyond a close march
  a = act(rs, foot.id);
  assert.ok(a && a.kind !== 'fight', 'does NOT charge a foe beyond a close march (it marches instead): ' + JSON.stringify(a));
});

test('advance 3: a tap / swipe order still OVERRIDES the auto-advance (manual control kept)', () => {
  const rs = held(5);
  const foot = rs.units.find(u => u.side === 'p1' && u.type === 'foot' && u.x != null);
  only(rs, [foot.id]);
  TR.apply(rs, { kind: 'order', ids: [foot.id], to: { x: foot.x + 40, y: foot.y + 30 } });
  assert.ok(TR.unit(rs, foot.id).order, 'the order sticks');
  assert.ok(!act(rs, foot.id), 'an ordered unit is not re-planned by the auto-advance');
});

test('advance 4: the ENEMY (non-held) side is unchanged — it still auto-marches with the ordinary aggro, not the wider held reach', () => {
  const rs = held(5);                                    // only p1 is held
  const efoot = rs.units.find(u => u.side === 'p2' && u.type === 'foot' && u.x != null);
  const foe = rs.units.find(u => u.side === 'p1' && u.type === 'foot' && u.x != null);
  only(rs, [efoot.id, foe.id]);
  // a foe between the held reach and the ordinary aggro: the HELD side would engage it, the enemy must NOT
  const held2 = reachOf(efoot), aggro = (X.SPEED[efoot.type] || 0) * X.TIME.stepMs / 1000 + X.CONTACT + (X.AUTO.aggro || 0);
  foe.x = efoot.x; foe.y = efoot.y - (aggro + (held2 - aggro) / 2);   // p2 is at the bottom → forward is smaller y
  const a = (TR.autoPlan(rs, 'p2') || []).find(x => x.id === efoot.id);
  assert.ok(a && a.kind !== 'fight', 'the enemy does not use the wider held engage reach: ' + JSON.stringify(a));
});
