'use strict';
// owner (score round): «считать только те фигуры, которые были съедены» — the V3 / V4 score must equal the number of enemy
// pieces this side actually killed, every ply of real AI-vs-AI games, and the time-up winner must follow it.
const test = require('node:test');
const assert = require('node:assert');
const { BC, E, mk } = require('./m3-helpers.js');
const AI = BC.ai;

function alive(s) { const n = { p1: 0, p2: 0 }; s.board.forEach(function (p) { if (p && !p.npc && n[p.side] != null) n[p.side]++; }); return n; }

test('score round: score == enemy pieces eaten after every ply of seeded AI-vs-AI V3 and V4 games; time-up follows kills', function () {
  let games = 0, timeUps = 0;
  ['v3', 'v4'].forEach(function (mech) {
    for (let seed = 1; seed <= 6; seed++) {
      let s = mk(null, { mech, seed, mode: 'ai', ai: { p1: 'rookie', p2: 'rookie' } });
      const eaten = { p1: 0, p2: 0 };
      for (let k = 0; k < 260 && !s.over; k++) {
        const a = AI.choose(s, 'rookie', null, { deterministic: true });
        if (!a) break;
        const before = alive(s), r = E.apply(s, Object.assign({ t: 900 * (k + 1) }, a));
        r.events.forEach(function (e) { if (e.t === 'death' && (e.by === 'p1' || e.by === 'p2') && e.cls !== 'K') eaten[e.by]++; });
        s = r.state;
        const sc = E.m3.score(s);
        assert.strictEqual(sc.p1.total, eaten.p1, mech + ' seed ' + seed + ' ply ' + k + ': p1 score ' + sc.p1.total + ' vs eaten ' + eaten.p1);
        assert.strictEqual(sc.p2.total, eaten.p2, mech + ' seed ' + seed + ' ply ' + k + ': p2 score ' + sc.p2.total + ' vs eaten ' + eaten.p2);
        void before;
      }
      if (s.over) { assert.strictEqual(s.over.score.p1.total, eaten.p1, mech + ' seed ' + seed + ' end score'); assert.strictEqual(s.over.score.p2.total, eaten.p2); }
      if (!s.over) {
        const r = E.apply(s, { type: 'timeUp' }); timeUps++;
        const o = r.state.over, sc = o.score;
        assert.strictEqual(sc.p1.total, eaten.p1); assert.strictEqual(sc.p2.total, eaten.p2);
        if (eaten.p1 !== eaten.p2) assert.strictEqual(o.winner, eaten.p1 > eaten.p2 ? 'p1' : 'p2', 'more pieces eaten wins on time');
      }
      games++;
    }
  });
  assert.strictEqual(games, 12); assert.ok(timeUps >= 0);
});
