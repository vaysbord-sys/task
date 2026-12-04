/* v2-ai.test.js — docs/V2-mechanics.md §9–§10: the AI under V2 picks legal, deterministic moves at every level, takes a
 * free kill, prices backfire / exposure, uses class skills, and never plays elixir specials / V5 supers. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, AI = BC.ai, D = BC.data;

const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
function m2(p1, p2, extra) {
  if (!p1.some(e => e.cls === 'K')) p1 = p1.concat([{ sq: 'a1', cls: 'K' }]);
  if (!p2.some(e => e.cls === 'K')) p2 = p2.concat([{ sq: 'h8', cls: 'K' }]);
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 'v4', mech: 'v2', seed: 41, clock: { ms: D.MATCH_MS }, setup: { p1, p2 } }, extra || {}));
}
const key = a => JSON.stringify([a.type, a.from, a.to, a.promo || null, a.skill2 || null]);

test('V2 AI 1: every level plays legal moves through 24 plies of a gifted V2 match (both sides), the same move twice', () => {
  for (const level of ['rookie', 'veteran', 'warlord']) {
    let s = E.newMatch({ tier: 'v4', mech: 'v2', seed: 31 + level.length, first: 'p2', mode: 'ai', ai: { p1: level, p2: level }, clock: { ms: D.MATCH_MS } });
    s = E.applyGifts(s, 'p1', E.autoGifts(s, 'p1', 1));
    s = E.applyGifts(s, 'p2', E.autoGifts(s, 'p2', 2));
    for (let k = 0; k < 24 && !s.over; k++) {
      const r = AI.plan(s, level, null, { deterministic: true });
      assert.equal(r.v2, true);
      const a = r.action;
      assert.ok(!a.special && !a.super && a.faces === undefined, 'no elixir special / V5 super / forced faces');
      const legal = E.legalActions(s, { cards: false, strikes: false, fate: false, skills: false, skills2: true }).map(key);
      assert.ok(legal.indexOf(key(a)) >= 0, level + ' ply ' + k + ' ' + key(a));
      if (k % 6 === 0) assert.deepEqual(AI.choose(s, level, null, { deterministic: true }), a, 'deterministic');
      s = E.apply(s, a).state;
    }
  }
});

test('V2 AI 2: takes a free K.O. on a wounded Queen and does not throw its Queen at a 3-pip Rook', () => {
  // p1 Rook can strike a 1 ❤ Queen; everything else is quiet
  let s = m2([{ sq: 'd1', cls: 'R' }, { sq: 'h2', cls: 'P' }], [{ sq: 'd7', cls: 'Q', hp: 1 }, { sq: 'a7', cls: 'P' }]);
  for (const level of ['veteran', 'warlord']) {
    const a = AI.choose(s, level, null, { deterministic: true });
    assert.equal(a.type, 'attack', level); assert.equal(a.to, 'd7', level);
  }
  // the Queen faces a fresh, armoured Rook guarded by a pawn: attacking (exposed after, backfire risk) is not the plan
  s = m2([{ sq: 'd1', cls: 'Q' }, { sq: 'a2', cls: 'P' }, { sq: 'b2', cls: 'P' }], [{ sq: 'd6', cls: 'R', pips: 3 }, { sq: 'c7', cls: 'P' }, { sq: 'e7', cls: 'P' }]);
  const a = AI.choose(s, 'warlord', null, { deterministic: true });
  assert.ok(!(a.type === 'attack' && a.from === 'd1' && a.to === 'd6'), JSON.stringify(a));
});

test('V2 AI 3: uses a ready class skill when it decides the blow (Ram for the K.O. on a 2 ❤ armoured Rook)', () => {
  const s = m2([{ sq: 'd1', cls: 'R' }], [{ sq: 'd6', cls: 'R', hp: 2, pips: 3 }, { sq: 'a7', cls: 'P' }]);
  const a = AI.choose(s, 'warlord', null, { deterministic: true });
  assert.equal(a.type, 'attack'); assert.equal(a.to, 'd6'); assert.equal(a.skill2, 'ram');
  const r = E.apply(s, a);
  assert.equal(r.state.players.p1.sk2.R, true);
});

test('V2 AI 4: evaluate on V2 positions — K4 is off, planAsync resolves with a legal move', async () => {
  const s = E.newMatch({ tier: 'v4', mech: 'v2', seed: 7 });
  assert.equal(AI._v4.K4.simple(s), false);
  const job = AI.planAsync(s, 'veteran', null, { deterministic: true });
  const r = await job.promise;
  assert.equal(r.v2, true);
  E.apply(s, r.action);
});
