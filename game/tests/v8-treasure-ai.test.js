'use strict';
/* V8 «Сокровища» / Treasure — the brains (js/ai-treasure.js): every level plays whole matches with no rejected input and ends
   each turn with endTurn; plans are deterministic and never peek at the dice (a different diceSeed gives the same plan);
   the rookie ignores the defender's helpers, the veteran does not; the warlord sequences its top attacks for the best total;
   cannon crew states: the AI never orders an anchored or silenced cannon to move, shoots a last gunner / a wounded gun first;
   the time budget. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { TR, AIT, X, fresh, only, put, match } = require('./v8-treasure-helpers.js');

const LEVELS = ['rookie', 'veteran', 'warlord'];

test('every level: whole matches, no rejected input, every plan ends with endTurn', () => {
  const pairs = [['rookie', 'veteran'], ['veteran', 'warlord'], ['warlord', 'rookie']];
  pairs.forEach(([a, b], i) => {
    const m = match(31 + i * 17, a, b);
    assert.equal(m.rejects, 0, a + ' v ' + b);
    assert.ok(m.rs.over, 'finished');
    assert.ok(m.rs.round <= X.TURNS.limit + X.TURNS.overtime);
  });
  const rs = fresh(5);
  LEVELS.forEach(lv => {
    const p = AIT.plan(rs, 'p1', lv);
    assert.ok(p.length >= 1);
    assert.equal(p[p.length - 1].kind, 'endTurn');
    p.forEach(i => assert.equal(i.side, 'p1'));
  });
  assert.deepEqual(AIT.plan(rs, 'p2', 'veteran'), [], 'not its turn');
});

test('deterministic, and no peeking: the same plan for a different dice seed; plan() does not mutate the state', () => {
  const rs = TR.create({ seed: 77, ai: { p1: 'warlord', p2: 'veteran' }, human: [] });
  for (let t = 0; t < 14 && !rs.over; t++) {
    const s = rs.side, lv = s === 'p1' ? 'warlord' : 'veteran';
    const h0 = TR.hash(rs);
    const a = AIT.plan(rs, s, lv), b = AIT.plan(rs, s, lv);
    assert.equal(TR.hash(rs), h0, 'no mutation');
    assert.deepEqual(a, b);
    const other = TR.clone(rs); other.diceSeed = (rs.diceSeed ^ 0x5A5A5A5A) >>> 0; other.k = rs.k + 7;
    assert.deepEqual(AIT.plan(other, s, lv), a, 'the plan never depends on the dice');
    a.forEach(i => { if (!rs.over) assert.ok(TR.apply(rs, i).ok); });
  }
});

test('the rookie ignores the defender\'s helpers; the veteran counts them', () => {
  const rs = fresh(8);
  only(rs, ['p1:F-L', 'p2:F-R', 'p2:F-CR', 'p2:F-L', 'p2:CN-C']);
  put(rs, 'p1:F-L', 300, 300);
  put(rs, 'p2:F-R', 300, 370); put(rs, 'p2:F-CR', 230, 420); put(rs, 'p2:F-L', 370, 420);
  const pv = TR.preview(rs, 'p1:F-L', 'p2:F-R');
  assert.ok(pv.joinD.length >= 2, 'the target has helpers');
  const rk = AIT.evalAttack(rs, 'p1:F-L', 'p2:F-R', 'rookie');
  const vt = AIT.evalAttack(rs, 'p1:F-L', 'p2:F-R', 'veteran');
  assert.equal(rk.ok, true, 'rookie: own force 1 ≥ the target\'s own 1');
  assert.equal(vt.ok, false, 'veteran: the odds with helpers are bad');
});

test('the warlord sequences its top attacks: the chosen order has the best total EV of every order', () => {
  let checked = 0;
  for (let seed = 1; seed <= 40 && checked < 3; seed++) {
    const rs = TR.create({ seed, ai: { p1: 'warlord', p2: 'warlord' }, human: [] });
    for (let t = 0; t < 30 && !rs.over && checked < 3; t++) {
      const s = rs.side;
      const strikes = AIT._.chooseStrikes(rs, s, 'warlord', v => v, AIT.posture(rs, s, 'warlord'));
      if (strikes.length >= 2) {
        const top = strikes.slice(0, Math.min(3, strikes.length));
        const total = order => {
          const sc = TR.clone(rs); let sum = 0;
          order.forEach(c => { const e = AIT.evalAttack(sc, c.id, c.target, 'warlord'); sum += e ? e.ev : 0; TR.apply(sc, { kind: 'attack', id: c.id, target: c.target, side: s }); });
          return sum;
        };
        const best = total(top);
        AIT._.permute(top).forEach(p => assert.ok(total(p) <= best + 1e-9));
        checked++;
      }
      AIT.plan(rs, s, 'warlord').forEach(i => { if (!rs.over) TR.apply(rs, i); });
    }
  }
  assert.ok(checked >= 1, 'found a turn with several strikes');
});

test('cannon crew states: the manual AI never orders a cannon to move; the gunner is a prime shot (silences the gun)', () => {
  [3, 21].forEach(seed => {
    const rs = TR.create({ seed, ai: { p1: 'warlord', p2: 'veteran' }, human: [] });
    for (let t = 0; t < 60 && !rs.over; t++) {
      const s = rs.side, plan = AIT.plan(rs, s, s === 'p1' ? 'warlord' : 'veteran');
      plan.forEach(i => {
        if (rs.over) return;
        if (i.kind === 'order') i.ids.forEach(id => {
          const u = TR.unit(rs, id), c = u && u.type === 'gunner' ? TR.unit(rs, u.cannon) : u;
          assert.notEqual(c && c.type, 'cannon', 'the manual AI never orders a cannon to move');
        });
        assert.ok(TR.apply(rs, i).ok);
      });
    }
  });
  // an enemy cannon with its (single, so last) gunner in range: the veteran shoots the gunner to silence the gun
  const rs = fresh(7);
  only(rs, ['p1:CN-L', 'p1:G-L', 'p2:CN-L', 'p2:G-L', 'p2:F-CR']);
  put(rs, 'p2:F-CR', 590, 990);
  const move = (id, x, y) => { const c = TR.unit(rs, id); c.x = x; c.y = y; (c.gunners || []).forEach((g, i) => { const u = g && TR.unit(rs, g); if (u) { const sp = TR.gunnerSpot(c, i); u.x = sp.x; u.y = sp.y; } }); };
  // ADDENDUM 20: off the centre line — the castle (300,500) would block the ball (the line passes between it and the west fort)
  move('p1:CN-L', 180, 400); move('p2:CN-L', 180, 650);
  assert.equal(TR.cannonState(rs, 'p2:CN-L'), 'ready');
  const shot = AIT.plan(rs, 'p1', 'veteran').find(i => i.kind === 'fire');
  assert.ok(shot);
  assert.equal(shot.target, 'p2:G-L', 'shoots the gunner to silence the gun');
});

test('time budget: a plan takes well under 100 ms', () => {
  const rs = TR.create({ seed: 12, ai: { p1: 'warlord', p2: 'warlord' }, human: [] });
  let max = 0;
  for (let t = 0; t < 24 && !rs.over; t++) {
    const t0 = process.hrtime.bigint();
    const p = AIT.plan(rs, rs.side, 'warlord');
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    max = Math.max(max, ms);
    p.forEach(i => { if (!rs.over) TR.apply(rs, i); });
  }
  assert.ok(max < 100, 'max ' + max.toFixed(1) + ' ms');
});

test('BC.ai.treasure is wired', () => {
  const BC = require('./load.js');
  assert.equal(BC.ai.treasure, AIT);
  assert.deepEqual(AIT.LEVELS, LEVELS);
});
